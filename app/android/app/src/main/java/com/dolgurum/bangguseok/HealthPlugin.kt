package com.dolgurum.bangguseok

import android.content.Intent
import android.net.Uri
import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import java.time.ZoneId
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.Period

/**
 * 11/24 헬스 커넥트(Health Connect): 삼성 헬스가 센 걸음을 그대로 받아 옴 → 삼성 헬스 숫자와 같게.
 * 걸음 수 '읽기' 하나만 요청. 웹 화면에서 window.Capacitor.Plugins.Health 로 부름.
 *  status()       → { available, update, granted }
 *  request()      → 권한 화면 → { granted }
 *  steps()        → { ok, day, steps(12/5: 삼성 헬스 기록 합 우선, debug.src), history{ "2026-11-23": n, ... 7일 }, hours{ "2026-11-23": [0시..23시 걸음 24개], ... 오늘+7일 }, hourGaps{ 날: [[첫 시, 끝 시, 걸음], ...] 70분 넘는 덩어리 기록 } }
 *  openSettings() → 헬스 커넥트 설정 화면
 */
@CapacitorPlugin(name = "Health")
class HealthPlugin : Plugin() {
    private val perms = setOf(HealthPermission.getReadPermission(StepsRecord::class))
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val hcPkg = "com.google.android.apps.healthdata"

    private fun sdk(): Int = try { HealthConnectClient.getSdkStatus(context, hcPkg) } catch (e: Exception) { HealthConnectClient.SDK_UNAVAILABLE }
    private fun client() = HealthConnectClient.getOrCreate(context, hcPkg)
    private suspend fun granted(): Boolean = try { client().permissionController.getGrantedPermissions().containsAll(perms) } catch (e: Exception) { false }
    private fun key(d: LocalDate) = "${d.year}-${d.monthValue}-${d.dayOfMonth}"   // 웹과 같은 형식 (0 채우지 않음)

    @PluginMethod
    fun status(call: PluginCall) {
        scope.launch {
            val s = sdk()
            val r = JSObject()
            r.put("available", s == HealthConnectClient.SDK_AVAILABLE)
            r.put("update", s == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED)
            r.put("granted", s == HealthConnectClient.SDK_AVAILABLE && granted())
            call.resolve(r)
        }
    }

    @PluginMethod
    fun request(call: PluginCall) {
        val s = sdk()
        if (s == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {   // 헬스 커넥트 앱 설치·업데이트 필요 (안드로이드 13 이하)
            try {
                val i = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$hcPkg&url=healthconnect%3A%2F%2Fonboarding"))
                i.setPackage("com.android.vending"); i.putExtra("overlay", true); i.putExtra("callerId", context.packageName)
                activity.startActivity(i)
            } catch (e: Exception) {}
            val r = JSObject(); r.put("granted", false); r.put("reason", "update"); call.resolve(r); return
        }
        if (s != HealthConnectClient.SDK_AVAILABLE) { val r = JSObject(); r.put("granted", false); r.put("reason", "unavailable"); call.resolve(r); return }
        val intent = PermissionController.createRequestPermissionResultContract(hcPkg).createIntent(context, perms)
        startActivityForResult(call, intent, "afterRequest")
    }

    @ActivityCallback
    private fun afterRequest(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        scope.launch { val r = JSObject(); r.put("granted", granted()); call.resolve(r) }
    }

    @PluginMethod
    fun steps(call: PluginCall) {
        scope.launch {
            val r = JSObject()
            try {
                if (sdk() != HealthConnectClient.SDK_AVAILABLE || !granted()) { r.put("ok", false); r.put("reason", "permission"); call.resolve(r); return@launch }
                val today = LocalDate.now()
                val start = today.minusDays(7).atStartOfDay()
                val end = today.plusDays(1).atStartOfDay()
                val rows = client().aggregateGroupByPeriod(
                    AggregateGroupByPeriodRequest(setOf(StepsRecord.COUNT_TOTAL), TimeRangeFilter.between(start, end), Period.ofDays(1)))
                /* 11/24 보스 폰: 삼성 헬스 '걸음' 켰는데도 0 → 합계(aggregate)는 '데이터 우선순위' 목록에 든 앱만 셈.
                   그래서 걸음 기록을 직접 읽어 앱별로 더해 둠 → 합계가 0이면 삼성 헬스 것(없으면 가장 많은 앱) 사용 */
                val zone = ZoneId.systemDefault()
                val byDay = HashMap<LocalDate, HashMap<String, Long>>()
                val byHour = HashMap<LocalDate, HashMap<String, DoubleArray>>()   // 11/28 보스 '일 = 시간대 그래프': 날·앱별 0~23시 걸음 (12/16: 짧은 기록을 걸친 시간에 비율로)
                val byGap = HashMap<LocalDate, HashMap<String, ArrayList<DoubleArray>>>()   // 12/16: 70분 넘는 덩어리 기록 [첫 시, 끝 시, 걸음]
                val nowMs = System.currentTimeMillis()
                var recN = 0
                var token: String? = null
                do {
                    val res = client().readRecords(ReadRecordsRequest(StepsRecord::class, TimeRangeFilter.between(start, end), pageSize = 5000, pageToken = token))
                    for (rec in res.records) {
                        recN++
                        val o = rec.metadata.dataOrigin.packageName
                        /* 12/5 보스 '삼성 5784·방구석 5671': 0시를 걸친 기록은 시간 비율로 두 날에 나눔 (예전: 시작한 날에 다 넣음) */
                        val st = rec.startTime.atZone(zone); val en = rec.endTime.atZone(zone)
                        val len = en.toInstant().toEpochMilli() - st.toInstant().toEpochMilli()
                        if (len <= 0L || st.toLocalDate() == en.toLocalDate()) {
                            val m = byDay.getOrPut(st.toLocalDate()) { HashMap() }; m[o] = (m[o] ?: 0L) + rec.count
                        } else {
                            var day = st.toLocalDate(); var left = rec.count
                            while (!day.isAfter(en.toLocalDate())) {
                                val a = maxOf(st.toInstant().toEpochMilli(), day.atStartOfDay(zone).toInstant().toEpochMilli())
                                val b = minOf(en.toInstant().toEpochMilli(), day.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli())
                                val c = if (day == en.toLocalDate()) left else Math.round(rec.count.toDouble() * maxOf(0L, b - a) / len)
                                left -= c
                                val m = byDay.getOrPut(day) { HashMap() }; m[o] = (m[o] ?: 0L) + c
                                day = day.plusDays(1)
                            }
                        }
                        /* 12/16 보스 '일 걸음 수 비어 있는 시간·정확도 안 맞음': 예전엔 기록 하나를 '가운데 시각' 한 칸에 몰아넣었음.
                           이제 70분 이하 기록은 걸친 시간 칸에 시간 비율로 나눔. 그보다 긴 기록(삼성 헬스가 몇 시간·하루를 한 덩어리로 넘긴 경우)은
                           시간별로 모르는 '덩어리'로 따로 보냄 → 웹이 점선으로 그 구간에 고르게 그림. 끝 시각이 지금보다 뒤면 지금까지로 자름 */
                        val sMs = rec.startTime.toEpochMilli(); val eMs = minOf(rec.endTime.toEpochMilli(), nowMs).coerceAtLeast(sMs)
                        if (eMs - sMs <= 70L * 60 * 1000) {
                            if (eMs <= sMs) { val z = rec.startTime.atZone(zone); val hm = byHour.getOrPut(z.toLocalDate()) { HashMap() }; hm.getOrPut(o) { DoubleArray(24) }[z.hour] += rec.count.toDouble() }
                            else {
                                var hs = rec.startTime.atZone(zone).withMinute(0).withSecond(0).withNano(0)
                                while (hs.toInstant().toEpochMilli() < eMs) {
                                    val he = hs.plusHours(1); val a = maxOf(sMs, hs.toInstant().toEpochMilli()); val b = minOf(eMs, he.toInstant().toEpochMilli())
                                    if (b > a) { val hm = byHour.getOrPut(hs.toLocalDate()) { HashMap() }; hm.getOrPut(o) { DoubleArray(24) }[hs.hour] += rec.count.toDouble() * (b - a) / (eMs - sMs) }
                                    hs = he
                                }
                            }
                        } else {   // 덩어리: 날마다 [첫 시, 끝 시, 걸음]
                            var day = rec.startTime.atZone(zone).toLocalDate(); val lastDay = java.time.Instant.ofEpochMilli(eMs - 1).atZone(zone).toLocalDate()
                            while (!day.isAfter(lastDay)) {
                                val a = maxOf(sMs, day.atStartOfDay(zone).toInstant().toEpochMilli()); val b = minOf(eMs, day.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli())
                                if (b > a) {
                                    val c = rec.count.toDouble() * (b - a) / (eMs - sMs)
                                    val ha = java.time.Instant.ofEpochMilli(a).atZone(zone).hour; val hb = java.time.Instant.ofEpochMilli(b - 1).atZone(zone).hour
                                    byGap.getOrPut(day) { HashMap() }.getOrPut(o) { ArrayList() }.add(doubleArrayOf(ha.toDouble(), hb.toDouble(), c))
                                }
                                day = day.plusDays(1)
                            }
                        }
                    }
                    token = res.pageToken
                } while (token != null && recN < 60000)
                val agg = HashMap<LocalDate, Long>()
                for (g in rows) agg[g.startTime.toLocalDate()] = g.result[StepsRecord.COUNT_TOTAL] ?: 0L
                /* 12/5 보스 폰: 합계(aggregate)가 삼성 헬스보다 113 적음 → 합계는 '데이터 우선순위'로 여러 앱·폰 자체 걸음(안드로이드 14+)을 섞어 겹친 시간을 지움.
                   그래서 이제 삼성 헬스가 남긴 기록이 있으면 그 합을 그대로 씀 (삼성 헬스 화면 숫자와 같게).
                   단, 삼성 합이 합계의 1.5배를 넘으면(시계·폰 기록이 둘 다 들어와 겹친 경우) 합계를 씀 */
                val SH = "com.sec.android.app.shealth"
                fun pickSrc(d: LocalDate): String {
                    val a = agg[d] ?: 0L
                    val s = byDay[d]?.get(SH) ?: 0L
                    if (s > 0 && (a <= 0L || s * 2 <= a * 3)) return "shealth"
                    if (a > 0) return "agg"
                    return "max"
                }
                fun pick(d: LocalDate): Long {
                    val m = byDay[d]
                    return when (pickSrc(d)) {
                        "shealth" -> m?.get(SH) ?: 0L
                        "agg" -> agg[d] ?: 0L
                        else -> m?.values?.maxOrNull() ?: 0L
                    }
                }
                val hist = JSObject()
                for (i in 1..7) { val d = today.minusDays(i.toLong()); hist.put(key(d), pick(d)) }
                val now = pick(today)
                /* 시간대: 하루 합계와 같은 앱(삼성 헬스 우선, 없으면 가장 많은 앱)의 시간별 걸음 → 하루 합계에 맞춰 비율로 맞춤 */
                val hours = JSObject(); val hourGaps = JSObject()
                for (i in 0..7) {
                    val d = today.minusDays(i.toLong()); val hm = byHour[d] ?: HashMap(); val gm = byGap[d] ?: HashMap()
                    fun all(o: String) = (hm[o]?.sum() ?: 0.0) + (gm[o]?.sumOf { it[2] } ?: 0.0)
                    val o = if (all(SH) > 0) SH else (hm.keys + gm.keys).maxByOrNull { all(it) } ?: continue
                    val arr = hm[o] ?: DoubleArray(24); val gs = gm[o] ?: ArrayList()
                    val sum = all(o); val tot = pick(d); if (sum <= 0.0) continue
                    val f = if (tot > 0) tot / sum else 1.0
                    val ja = JSArray(); for (h in 0..23) ja.put(Math.round(arr[h] * f))
                    hours.put(key(d), ja)
                    val jg = JSArray(); for (g in gs) { val x = JSArray(); x.put(g[0].toInt()); x.put(g[1].toInt()); x.put(Math.round(g[2] * f)); jg.put(x) }
                    hourGaps.put(key(d), jg)
                }
                r.put("hours", hours); r.put("hourGaps", hourGaps)
                val dbg = JSObject()   // 실험실 화면용: 오늘 합계 · 기록 수 · 앱별 걸음
                dbg.put("agg", agg[today] ?: 0L); dbg.put("records", recN); dbg.put("src", pickSrc(today))
                dbg.put("hourDays", hours.length()); dbg.put("hourOrigins", (byHour[today]?.keys ?: emptySet<String>()).joinToString(",") { it.substringAfterLast('.') })   // 11/30: 시간대 자료가 며칠치 왔는지
                val og = JSObject(); (byDay[today] ?: HashMap()).forEach { (k, v) -> og.put(k, v) }; dbg.put("origins", og)
                r.put("debug", dbg)
                r.put("apk", StepsPlugin.apkVer(context))
                r.put("ok", true); r.put("day", key(today)); r.put("steps", now); r.put("history", hist)
            } catch (e: Exception) {
                r.put("ok", false); r.put("reason", "error"); r.put("msg", e.javaClass.simpleName + ": " + (e.message ?: ""))
            }
            call.resolve(r)
        }
    }

    @PluginMethod
    fun openSettings(call: PluginCall) {
        try { activity.startActivity(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS)) } catch (e: Exception) {}
        call.resolve()
    }
}

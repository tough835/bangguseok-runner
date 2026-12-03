package com.dolgurum.bangguseok;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(StepsPlugin.class);   // 24시간 걸음 칩
        registerPlugin(TtsPlugin.class);     // 음성 안내 (화면 꺼져도)
        registerPlugin(MeterPlugin.class);   // 운동 1회 데이터·배터리 측정
        registerPlugin(BaroPlugin.class);    // 기압계 → 운동 중 고도 (11/18)
        registerPlugin(WorkoutPlugin.class); // 워치에 운동 숫자 알림 · 이어폰 톡 일시정지 (11/18)
        registerPlugin(KeepPlugin.class);
        registerPlugin(HealthPlugin.class);  // 헬스 커넥트: 삼성 헬스 걸음을 그대로 (11/24)    // 기록 지키기: 기록 거울 파일 → 안드로이드 자동 백업으로 재설치·폰 교체 때 되살림 (11/23)
        super.onCreate(savedInstanceState);
        // 안드로이드 13+: 알림 권한이 있어야 '기록 중' 알림이 떠서 잠금 중 GPS가 유지됨
        // 12/3 보스 승인 A안: 앱 켜자마자 묻던 알림 권한은 뺌 → 바깥 운동 첫 출발 때 위치 안내 '다음' 뒤(Workout.askNotif)·운동 알림 처음 띄울 때(Workout.show)
        // 폰 '뒤로' = 화면 한 단계만 닫기 (11/17 보스 승인).
        // 웹 화면(index.html)의 bgrBack()이 팝업·내 기록·코스 화면을 하나씩 닫고, 운동 중이면 끝낼지 묻는다.
        // 닫을 것이 없으면(첫 화면) 앱을 끄지 않고 뒤로 보낸다 — 잠금 중 GPS·걸음 기록이 끊기지 않게.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                try {
                    getBridge().getWebView().evaluateJavascript(
                        "(function(){try{return !!(window.bgrBack&&window.bgrBack())}catch(e){return false}})()",
                        v -> { if (!"true".equals(v)) moveTaskToBack(true); });
                } catch (Exception e) {
                    moveTaskToBack(true);
                }
            }
        });
    }
}

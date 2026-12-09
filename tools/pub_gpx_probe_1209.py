#!/usr/bin/env python3
"""12/9 재점검 4번 '공공 공식 코스 중 넣을 만한 것': 공공데이터포털 GPX 파일 받기 시도 (Actions에서만 — 클라우드 작업창은 data.go.kr 막힘)
대상: 15108080 국가숲길 코스(GPX) · 15098179 오감만족 숲길(GPX, 서울둘레길 8·한라산둘레길 4·내포 8·광릉 1) · 15108086 전국 주요 봉우리 코스(GPX, 크기만)
결과: tools/src/pub_gpx/<번호>.zip (받힌 것) + data/recheck/pub/probe.json (어떻게 됐는지)"""
import re, json, os, urllib.request, http.cookiejar
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.addheaders = [('User-Agent', 'Mozilla/5.0 (bangguseok-runner data check)')]
os.makedirs('tools/src/pub_gpx', exist_ok=True); os.makedirs('data/recheck/pub', exist_ok=True); log = {}
for pk, big in (('15108080', False), ('15098179', False), ('15108086', True)):
    L = log[pk] = {}
    try:
        html = op.open('https://www.data.go.kr/data/%s/fileData.do' % pk, timeout=60).read().decode('utf-8', 'ignore')
    except Exception as e: L['page'] = str(e); continue
    uddi = list(dict.fromkeys(re.findall(r"uddi:[0-9a-f\-_]+", html))); fids = list(dict.fromkeys(re.findall(r"FILE_\d{10,}", html)))
    L['uddi'] = uddi[:5]; L['fid'] = fids[:5]; L['js'] = [html[max(0, m.start() - 200):m.end() + 300] for m in re.finditer(r'fn_fileDataDown|fileDownload|selectFileDataDownload', html)][:4]
    urls = ['https://www.data.go.kr/tcs/dss/selectFileDataDownload.do?publicDataPk=%s&publicDataDetailPk=%s&fileDetailSn=1' % (pk, u) for u in uddi[:3]]
    urls += ['https://www.data.go.kr/cmm/cmm/fileDownload.do?atchFileId=%s&fileDetailSn=1' % f for f in fids[:3]]
    for u in urls:
        try:
            r = op.open(u, timeout=120); ct = r.headers.get('Content-Type'); cl = r.headers.get('Content-Length'); cd = r.headers.get('Content-Disposition')
            head = r.read(4); L.setdefault('tries', []).append([u, ct, cl, cd, head[:4].hex()])
            if head[:2] == b'PK' or (ct and 'json' not in ct and 'html' not in ct):
                if big and cl and int(cl) > 80 * 2**20: L['too_big'] = cl; break
                data = head + r.read(); open('tools/src/pub_gpx/%s.zip' % pk, 'wb').write(data); L['saved'] = len(data); break
            else:
                body = head + r.read(); txt = body.decode('utf-8', 'ignore'); open('data/recheck/pub/%s_info.json' % pk, 'w').write(txt[:200000]); L['tries'][-1].append(txt[:300])
                ids = re.findall(r'"atchFileId"\s*:\s*"([^"]+)"', txt); sns = re.findall(r'"fileDetailSn"\s*:\s*"?(\d+)', txt); L['atch'] = [ids[:3], sns[:3]]
                for fid in dict.fromkeys(ids):
                    for sn in list(dict.fromkeys(sns))[:3] or ['1']:
                        u3 = 'https://www.data.go.kr/cmm/cmm/fileDownload.do?atchFileId=%s&fileDetailSn=%s&dataNm=x' % (fid, sn)
                        try:
                            r3 = op.open(u3, timeout=600); cl3 = r3.headers.get('Content-Length'); L['tries'].append([u3, r3.headers.get('Content-Type'), cl3])
                            if big and cl3 and int(cl3) > 80 * 2**20: L['too_big'] = cl3; continue
                            d3 = r3.read(); L['tries'][-1].append(d3[:4].hex())
                            if d3[:2] == b'PK' or d3[:5] == b'<?xml': open('tools/src/pub_gpx/%s.zip' % pk, 'wb').write(d3); L['saved'] = len(d3)
                        except Exception as e: L['tries'].append([u3, 'ERR', str(e)])
                if L.get('saved'): break
                m = re.search(r'"(?:atchFileId|fileId)"\s*:\s*"([^"]+)"', body.decode('utf-8', 'ignore'))
                url2 = re.search(r'"(?:url|downloadUrl|fileUrl)"\s*:\s*"([^"]+)"', body.decode('utf-8', 'ignore'))
                if url2:
                    u2 = url2.group(1).replace('\\/', '/'); u2 = u2 if u2.startswith('http') else 'https://www.data.go.kr' + u2
                    r2 = op.open(u2, timeout=300); d2 = r2.read(); L['tries'].append([u2, r2.headers.get('Content-Type'), len(d2), d2[:4].hex()])
                    if d2[:2] == b'PK' and not (big and len(d2) > 80 * 2**20): open('tools/src/pub_gpx/%s.zip' % pk, 'wb').write(d2); L['saved'] = len(d2); break
        except Exception as e: L.setdefault('tries', []).append([u, 'ERR', str(e)])
    print(pk, json.dumps(L, ensure_ascii=False)[:1500], flush=True)
json.dump(log, open('data/recheck/pub/probe.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

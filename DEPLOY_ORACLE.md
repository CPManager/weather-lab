# Weather Lab — Oracle Cloud 배포 가이드

기존 `money_check`(모아 가계부)가 운영 중인 Oracle Cloud Always Free VM에 **Weather Lab** 정적 날씨 대시보드를 추가하는 절차입니다.

원본 `money_check/docker-compose.yml`과 `money_check/Caddyfile`은 **수정하지 않고**, `docker-compose.override.yml` + `Caddyfile.multi` + `caddy_sites/weather.caddy` 조합으로 병합해 추후 `git pull` 충돌을 방지합니다.

---

## 1. DuckDNS 서브도메인 추가

1. https://www.duckdns.org 접속 후 로그인 (기존 가계부 도메인을 등록한 계정)
2. 상단 **sub domain** 입력칸에 새 이름 입력 (예: `my-weather`) → **add domain** 클릭
3. 새로 추가된 도메인의 **current ip** 칸에 **기존 가계부 도메인과 동일한 Oracle VM 공인 IP** 입력
4. **update ip** 클릭 → `ip updated` 메시지 확인
5. DNS 반영 확인:
   ```bash
   getent hosts my-weather.duckdns.org
   ```

> 기존 가계부(`MOA_DOMAIN`)와 **서브도메인만 다르고 공인 IP는 동일**합니다. 기존 `moa-caddy`가 도메인명(SNI)으로 트래픽을 완전히 분리하고, HTTPS 인증서도 자동 발급합니다.

---

## 2. 보안 격리 구조

추가 포트 개방 없이 기존 `80`/`443` 포트만 공유하면서, **외부 트래픽이 날씨 도메인을 타고 다른 컨테이너(`moa:4000` 등)로 넘어가지 않도록** 다중 차단했습니다.

```text
Internet ── HTTPS(443) ──> moa-caddy
                            ├── {$MOA_DOMAIN}     ──> reverse_proxy moa:4000 (가계부)
                            └── {$WEATHER_DOMAIN} ──> file_server /srv/weather (정적 파일만)
                                                      • reverse_proxy 없음 (내부 컨테이너 접근 불가)
                                                      • GET / HEAD 외 메서드 → 405
                                                      • 허용된 정적 파일 외(.git, .env, deploy/, /api/*) → 404
                                                      • /home/ubuntu/weather-lab 읽기 전용(:ro) 마운트
```

적용된 보안 헤더:
- `Content-Security-Policy` (허용된 날씨 API/타일/CDN 출처만 허용, `frame-ancestors 'none'`)
- `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`
- `Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=()`
- `Referrer-Policy: strict-origin-when-cross-origin`, `-Server`

---

## 3. Oracle VM 배포 명령

```bash
# 1) Weather Lab 저장소 클론
git clone https://github.com/CPManager/weather-lab.git ~/weather-lab

# 2) money_check 디렉터리에 override 및 Caddy 확장 파일 배치 (원본 파일 미수정)
cd ~/money_check
mkdir -p caddy_sites
cp ~/weather-lab/deploy/docker-compose.override.yml ./docker-compose.override.yml
cp ~/weather-lab/deploy/Caddyfile.multi ./Caddyfile.multi
cp ~/weather-lab/deploy/weather.caddy ./caddy_sites/weather.caddy

# 3) .env에 WEATHER_DOMAIN 및 (선택) KMA_API_KEY 추가
echo "WEATHER_DOMAIN=my-weather.duckdns.org" >> .env
# 기상청 공공데이터포털 인증키 발급 후 아래 줄 추가 (GitHub에 절대 커밋 금지)
# echo "KMA_API_KEY=여기에_인증키_입력" >> .env

# 4) weather-kma-proxy 빌드 및 Caddy 설정 적용
docker compose up -d --build weather-kma-proxy caddy
docker exec moa-caddy caddy validate --config /etc/caddy/Caddyfile
```

### 배포 확인 & 보안 격리 테스트
```bash
# 가계부 정상 여부
curl -fsS https://<MOA_DOMAIN>/api/health

# 날씨 대시보드 정적 파일 & 보안 헤더
curl -sI https://<WEATHER_DOMAIN>/ | head -n 20

# 격리 확인 (모두 404 또는 405여야 정상!)
curl -s -o /dev/null -w "/api/health -> %{http_code}\n" https://<WEATHER_DOMAIN>/api/health
curl -s -o /dev/null -w "/.git/HEAD -> %{http_code}\n" https://<WEATHER_DOMAIN>/.git/HEAD
curl -s -o /dev/null -w "/deploy/weather.caddy -> %{http_code}\n" https://<WEATHER_DOMAIN>/deploy/weather.caddy
curl -s -o /dev/null -w "POST / -> %{http_code}\n" -X POST https://<WEATHER_DOMAIN>/
```

---

## 4. 업데이트 & 롤백

```bash
# 일반 코드 업데이트 (컨테이너 재시작 불필요!)
cd ~/weather-lab && git pull

# Caddy 설정 자체를 바꾼 경우
cp ~/weather-lab/deploy/weather.caddy ~/money_check/caddy_sites/weather.caddy
docker exec moa-caddy caddy reload --config /etc/caddy/Caddyfile
```

> 롤백 시 `~/money_check/docker-compose.override.yml`을 제거한 뒤 `docker compose up -d caddy`를 실행하면 즉시 기존 `money_check` 단독 구성으로 복구됩니다.

---

## 5. 모바일 PWA 설치

HTTPS로 배포되므로 **현재 위치(Geolocation)** 권한과 **홈 화면 설치**가 정상 동작합니다.

- **iPhone (Safari)**: `https://<WEATHER_DOMAIN>` 접속 → 하단 **공유(□↑)** → **홈 화면에 추가**
- **Android (Chrome)**: `https://<WEATHER_DOMAIN>` 접속 → 우측 상단 **메뉴(⋮)** → **앱 설치** (또는 **홈 화면에 추가**)

---
*구성 초안 보조: `local-llm-worker` (`luce-128K`)*

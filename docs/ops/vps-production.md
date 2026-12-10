# Live on one VPS for real users (Hostinger KVM 2)

Ye guide platform ko **asli users ke liye** ek VPS par live karti hai: apna domain, HTTPS, asli email, koi demo data nahi.
Har update ka tareeqa: code GitHub par push karein → VPS par ek command `scripts/vps-deploy.sh deploy`.

Stack (sab Docker mein, ek server par): MySQL, Redis, MinIO (uploads/media), ClamAV (virus scan), web app, workers, Caddy (HTTPS).
Files: `docker-compose.staging.yml` + `docker-compose.vps.yml`, script `scripts/vps-deploy.sh`, settings `.env.vps` (sirf server par).

**KVM 2 kaafi hai:** 2 vCPU, 8 GB RAM, 100 GB NVMe. Pehli build 15-25 minute leti hai, baad ki deploys jaldi hoti hain.

---

## 0. Pehle ye tayyar rakhein
- **Domain** (jaise `yoursite.com`) jis ki DNS settings aap badal sakein.
- **Moderation AI key**: Gemini ki free key https://aistudio.google.com/apikey (production mein mock moderation chalta hi nahi).
- **SMTP email** (sign-up confirm, password reset): Brevo, Mailgun, Amazon SES ya Zoho. Aap ko `host`, `port`, `user`, `password` milenge.
- GitHub par code `main` branch mein merged ho (PR #1).

## 1. VPS banayein (Hostinger hPanel)
1. hPanel → **VPS** → OS: **Ubuntu 24.04** (plain OS, koi control panel nahi).
2. Root password / SSH key set karein. VPS ka **public IP** note karein.
3. hPanel → VPS → **Firewall**: sirf ye inbound ports kholen: `22` (SSH), `80`, `443`. Baqi sab band (3306, 6379, 9000, 3000, 8025 bilkul nahi).

## 2. DNS (domain ki settings)
Domain ke DNS mein do **A records** banayein, dono VPS ke IP par:

| Type | Name | Value |
|---|---|---|
| A | `@` | `<VPS IP>` |
| A | `s3` | `<VPS IP>` |

(`s3.yoursite.com` uploads aur images ke liye hai.) DNS ko phailne mein kuch minute se kuch ghante lag sakte hain.

## 3. Server tayyar karein (ek dafa)
```bash
ssh root@<VPS IP>
apt-get update && apt-get -y upgrade
apt-get install -y git curl openssl
curl -fsSL https://get.docker.com | sh
docker compose version            # v2.24 ya naya hona chahiye
fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

## 4. Code GitHub se laayein (private repo: deploy key)
```bash
ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N ""
cat ~/.ssh/github_deploy.pub
```
GitHub → repo → **Settings → Deploy keys → Add deploy key**: upar wali line paste karein, **Allow write access OFF** rakhein.
```bash
printf 'Host github.com\n  IdentityFile ~/.ssh/github_deploy\n  IdentitiesOnly yes\n' >> ~/.ssh/config
git clone git@github.com:adeel4166/review-platform.git /opt/review-platform
cd /opt/review-platform
```

## 5. Settings (ek dafa)
Agar aap ke PC par tayyar `.env.vps` hai (repo folder mein, gitignored), to pehle use server par copy karein (apne PC ki PowerShell se):
`scp .env.vps root@<VPS IP>:/opt/review-platform/.env.vps`
Phir server par:
```bash
scripts/vps-deploy.sh setup        # .env.vps banata hai aur saare andar ke secrets khud generate karta hai
nano .env.vps                      # apni values bharein
```
`.env.vps` mein **zaroori**:
- `DOMAIN=yoursite.com` (bina `https://`)
- `MODERATION_PROVIDER=gemini` aur `MODERATION_API_KEY=...`
- `SMTP_URL=smtp://USER:PASSWORD@smtp.host.com:587` (port 465 ho to `smtps://`). Password mein `@ : / ?` jaise characters hon to URL-encode karein.
- `MAIL_FROM=no-reply@yoursite.com`

**Optional** (khaali chhoren to feature band): `SUPPORT_EMAIL`, Cloudinary, Amazon import keys (`GEMINI_API_KEY`, `GROQ_API_KEY`, `SCRAPER_API_KEY`, `FR/IT/DE_AMAZON_*`), Paddle (`PADDLE_*`), moderation lists, aur ye teen:
- **Google login**: `AUTH_GOOGLE_ID` + `AUTH_GOOGLE_SECRET`. Google Cloud Console mein OAuth client banayein (type "Web application"), Authorized redirect URI: `https://yoursite.com/api/auth/callback/google`. Dono set hon to login/sign-up par "Continue with Google" aa jata hai.
- **Bot check (CAPTCHA)**: `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`. Cloudflare dashboard -> Turnstile -> Add site (apna domain). Free hai. Dono set hon to sign-up, post, review aur "Report illegal content" form par check lag jata hai.
- **Error monitoring**: `SENTRY_DSN`. sentry.io (free plan) ya GlitchTip par project banayein aur DSN yahan daalein. Server ya worker mein koi error ho to wahan dikhega (emails/IPs pehle hata diye jate hain).
Save: `Ctrl+O`, Enter, `Ctrl+X`. Ye file kabhi GitHub par nahi jati (gitignored) aur sirf root parh sakta hai.

## 6. Live karein
```bash
scripts/vps-deploy.sh deploy
```
Ye khud check karta hai: settings, RAM, ports 80/443, aur ke DNS (`DOMAIN` aur `s3.DOMAIN`) isi server par point karta hai. Koi masla ho to saaf message deta hai aur kuch nahi chhedta.
Aakhir mein `live: https://yoursite.com` aata hai. Pehla HTTPS certificate ek minute tak le sakta hai.

## 7. Pehla admin account
```bash
scripts/vps-deploy.sh create-admin
```
Email aur password (kam se kam 12 characters) poochega. Phir `https://yoursite.com/login` par sign in karein. Admin ko pehli dafa **2FA** set karna hota hai (Google Authenticator / Authy): QR scan karein aur **recovery codes kahin mehfooz** rakhein.

## 8. Backups (zaroori)
```bash
scripts/vps-deploy.sh backup       # database + uploads + .env.vps -> /var/backups/review-platform
crontab -e                         # rozana raat 3 baje:
0 3 * * * cd /opt/review-platform && scripts/vps-deploy.sh backup >> /var/log/rp-backup.log 2>&1
```
Backups server se bahar bhi copy karein (hafte mein kam az kam ek dafa), jaise apne PC par:
`scp -r root@<VPS IP>:/var/backups/review-platform ./rp-backups`
`.env.vps` ki copy bhi backup mein hai: is ke baghair 2FA aur encrypted data wapas nahi khul sakta, isay mehfooz rakhein. Restore ka tareeqa: `docs/ops/restore-runbook.md`.

## 9. Har update ka tareeqa
Apne PC se code GitHub par push / PR merge karein (`main`), phir VPS par:
```bash
cd /opt/review-platform
scripts/vps-deploy.sh deploy
```
Ye `main` pull karta hai, naye migrations chalata hai, images dobara banata hai aur services restart karta hai. Data (database, uploads) mehfooz rehta hai.

## 10. Rozana ke commands
| Kaam | Command |
|---|---|
| Halat dekhein | `scripts/vps-deploy.sh status` |
| Logs | `scripts/vps-deploy.sh logs web` (ya `worker-core`, `worker-media`, `caddy`, `mysql`) |
| Restart | `scripts/vps-deploy.sh restart` |
| Band karein (data rehta hai) | `scripts/vps-deploy.sh stop` |
| Purane version par wapas | `git log --oneline -5`, phir `git checkout <commit>` aur `NO_PULL=1 scripts/vps-deploy.sh deploy` |

## 11. Launch se pehle checklist
- [ ] Jo API keys kabhi chat/screenshot mein share hui thin, unhein **naya bana kar** sirf `.env.vps` mein daalein.
- [ ] Email provider mein domain verify karein (SPF + DKIM DNS records), warna emails spam mein jayengi.
- [ ] Ek test account banayein: sign-up email aaye, password reset email aaye.
- [ ] Terms aur Privacy kisi wakeel se check karwayein.
- [ ] Paddle → Checkout settings → Default payment link: `https://yoursite.com/billing/pay`.
- [ ] Paddle mein webhook register karein: `https://yoursite.com/api/webhooks/paddle` (events `subscription.*`, `transaction.completed`); `PADDLE_*` `.env.vps` mein.
- [ ] Backup cron chal raha ho aur ek backup PC par copy ho.
- [ ] Turnstile aur Sentry keys lagayein (upar "Optional"), taake bots ruk jayein aur errors ka pata chale.
- [ ] Admin panel mein **Posts & reports** (`/admin/social`) roz dekhein: naye accounts ki posts approval ke liye wahan aati hain, aur reports/notices bhi.

## Masle aur hal
- `DNS: yoursite.com points to ...`: A records abhi phaile nahi ya ghalat IP hai. Thora intezar karein ya DNS theek karein.
- `port 80 is used by another program`: `systemctl disable --now apache2 nginx`.
- `worker-media` baar baar restart: `scripts/vps-deploy.sh logs worker-media` dekhein; user namespaces wala message aaye to wahi `sysctl` command chalayein.
- Site khulti hai lekin image upload fail: `s3.yoursite.com` ka DNS record ya firewall mein 443 check karein.
- Email nahi aa rahi: `scripts/vps-deploy.sh logs worker-core` mein SMTP error dekhein; `SMTP_URL` ka user/password/port check karein.

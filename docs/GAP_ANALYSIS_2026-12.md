# Gap analysis: kya kami hai, kya add karna chahiye (1 Dec 2026)

Ye analysis teen cheezon par based hai:
1. Code ka audit, jis ki file paths ke saath sab se ahem baatein khud dobara check ki gayin.
2. 15+ competitors ki research: Trustpilot, Judge.me, Yotpo, Okendo, Reviews.io, Feefo, Bazaarvoice, Trusted Shops, Avis Vérifiés, eKomi, Google, Amazon, LTK, Lemon8, TikTok Shop, Flip.
3. 2025-2026 ke qanoon: EU DSA, Omnibus/UCPD, France, Germany, Italy Law 34/2026, GDPR/CNIL, AI Act, FTC, Amazon Associates, UK DMCC, Pakistan PECA.

Main lawyer nahi hoon. EU launch se pehle legal cheezein kisi EU counsel se confirm karwayein.

## Jo pehle se mazboot hai (competitors se aage)

**Trust pipeline**
- MinHash near-duplicate detection
- Review burst detection
- Proof OCR, forgery check aur pHash
- Trust score bands
- Conflict-of-interest guard
- LLM moderation

**Compliance**
- DSA statement of reasons (`/decisions/[id]`) aur appeals
- GDPR export aur account deletion
- `/trust/how-reviews-work` page (Omnibus "verification kaise hoti hai" disclosure)
- Incentive disclosure

**Baqi**
- AI review summary, helpful votes aur verified badge
- Seller replies, team roles aur Safepay plans
- Amazon import aur affiliate click tracking
- 134 unit test files, 24 e2e specs, a11y gate aur Lighthouse gate

## A. Launch se pehle (blockers)

| # | Masla | Saboot | Kyun zaroori | Kaam |
|---|---|---|---|---|
| 1 | Photo posts aur reels bina moderation ke seedha PUBLISHED ho jate hain. Post/comment par report button bhi nahi | `app/api/posts/route.ts:126,186` | DSA Art. 16 notice-and-action; PECA; abuse aur spam ka khatra | Posts ko moderation pipeline se guzarna; har post/comment par "Report"; bina login ke illegal-content notice form |
| 2 | Error message user ko `.env.local` aur `CLOUDINARY_API_SECRET` dikhata hai | `posts/route.ts:113,234` | Internal setup leak hota hai | User ko generic message, detail sirf server log mein |
| 3 | `?invite=1` lagane se koi bhi user "Invited by the business" label le sakta hai | `server/reviews.ts:60` | Omnibus/UCPD ke tehat reviews ko galat dikhana; label ka bharosa khatam | Seller ka signed, ek dafa chalne wala invite token |
| 4 | Signup par terms maanne aur umar (16+) ka check nahi | `components/AuthForm.tsx` | DSA/GDPR minors, aur T&C ka binding hona | Checkbox aur age confirm |
| 5 | Cookie consent banner nahi hai | koi match nahi | CNIL ne 2025 mein is par bade jurmane kiye | Abhi sirf zaroori cookies hain to policy mein likh dein. Analytics ya pixel lagane se pehle banner jis mein "Tout refuser" "Accept" jitna hi aasaan ho |
| 6 | Google login wired hai magar chal nahi sakta (button bhi nahi). Email 2FA ka switch nakli hai | `server/auth.ts:105`, `SecurityPreferencesCard.tsx:62` | Toota hua feature bharosa khatam karta hai | Abhi dono hata dein; Google login baad mein theek se |
| 7 | Error monitoring aur metrics nahi | koi Sentry/OTel nahi | Live par crash ka pata hi nahi chalega | Sentry (free tier) aur uptime monitor |
| 8 | Register, review aur post par CAPTCHA nahi | sirf rate limits | Bot signups aur fake reviews | Cloudflare Turnstile (free, privacy-friendly) |
| 9 | (Code nahi, business) EU legal representative (DSA Art. 13 + GDPR Art. 27); Pakistan se EU data access ke liye SCC + TIA; processors ke saath DPA | – | Operator EU se bahar hai, ye zaroori hai | Ek EU rep service (dono roles ek provider kar sakta hai); hosting EU mein rakhein |

## B. Growth features (asar ke hisaab se)

1. **FR/IT/DE + Urdu translation aur automatic review translation.** Abhi poori site sirf English mein hai (`<html lang="en">`, sirf `i18n/en.ts`), jab ke import FR/IT/DE ka hai. "[product] avis / recensione / Erfahrungen" waali SEO searches bhi iske baghair nahi milengi. Judge.me 38 languages mein translate karta hai.
2. **Product page ki review UX.** Sort (most helpful, rating), filters (stars, photo waale reviews), user ke apne pros/cons, aur Q&A section. Abhi sirf newest-first aur "verified only" hai. 2026 mein ye har review platform par milta hai.
3. **Asli review-request flow.** Signed invite links, email aur **WhatsApp** reminders, aur seller ke orders ka CSV import. Isi se verified reviews milte hain aur sellers isi ke paise dete hain. Pakistan mein WhatsApp sab se bada channel hai.
4. **Pakistan wedge, sab se bada mauqa.** Research mein Pakistan ka koi independent product/seller review platform nahi mila. Is mein ye cheezein add karni hain:
   - Instagram/WhatsApp/Daraz sellers ke **trust profiles**: handle, phone, verified badge aur scam reports.
   - **"Ordered vs received" unboxing video reviews.**

   55% Pakistanis ko pichle saal fraud ka saamna hua, aur "jo order kiya wahi milega?" sab se bada dar hai.
5. **PWA aur web push.** Ye mobile-first social app hai magar manifest, service worker aur push teeno nahi hain.
6. **Product follow, wishlist aur price-drop alerts.** Follow ki API pehle se bani hai, sirf UI chahiye. Price alerts sirf API ke fresh prices se chalayein, Amazon ke rules ki wajah se.
7. **Search.** Abhi SQL LIKE hai. Is ki jagah MySQL FULLTEXT index aur ranking; "trending" ko asal mein calculate karein (abhi sirf categories ki list hai).
8. **Widgets ka pricing model.** Stars badge aur carousel free rakhein; AI summary, analytics aur syndication paid. Market ka anchor Judge.me ka $15/mo hai. PK mein PKR pricing.
9. **Google Product Ratings feed.** Kam se kam 50 reviews chahiye. Google Shopping mein stars woh cheez hai jis ke sellers sab se zyada paise dete hain. Baad mein aggregator partner banna ek moat hai.
10. **Reviewer reputation.** Badges, levels aur legal incentives. Points rating dekhe baghair milein, disclose hon, aur `is_incentivized` flag lage.
11. **Seller analytics.** Rating trend, sentiment topics aur AI reply suggestions. Abhi sirf clicks aur review count hai.
12. **Integrations (baad mein).** Shopify, Daraz, WooCommerce, public API/webhooks, aur brands ke liye disclosed sampling campaigns.

Chhote kaam:
- Notification emails abhi sirf 7 types ke liye jati hain; weekly digest add karein.
- Kuch admin APIs ki screen nahi hai: erasures, staff roles, 2FA reset.
- Detector signals (velocity, linked accounts) defined hain magar kabhi emit nahi hote.

## C. Ye mat karein (doosron ki galtiyan)

- **Reviewers ko apni jeb se paise na dein.** Flip ne $240M+ laga kar 2025 mein band kiya aur creators ke paise reh gaye. Payout sirf affiliate ya brand revenue se.
- **"Pay to hide" na banayein.** Paid plan kabhi review ki visibility nahi badlega; ye public guarantee dein. Trustpilot par yahi ilzaam laga hai.
- **Seller sirf khush customers ko invite na kar sake** (review gating). EU aur FTC dono mein illegal hai.
- **Amazon ke rules:**
  - Amazon ke prices sirf API ke fresh data se dikhayein. FR/IT/DE accounts abhi AssociateNotEligible hain, is liye abhi koi price nahi.
  - Affiliate links emails mein na dalein.
  - Amazon ke reviews ya stars copy na karein.
- **DMs/messaging abhi na banayein.** Moderation ka bojh bahut hai aur faida kam.

## D. Payments aur legal (business side)

- **Pakistan ke sellers:** Safepay theek hai, PayFast backup.
- **EU ke sellers:** Paddle (merchant of record, Pakistan supported) taake EU VAT Paddle sambhale.
- **Tax:** PSEB registration aur FBR active taxpayer list, is se IT-export par 0.25% final tax lagta hai.
- **DSA ki small-business exemption:** 50 se kam staff aur €10M se kam turnover par internal complaint system, transparency database aur KYBC ki zaroorat nahi. Phir bhi appeals aur sponsored label pehle se hain, ye achi baat hai.
- **Italy Law 34/2026** (7 Apr 2026 se): review experience ke 30 din ke andar aur receipt ke saath authentic maana jayega. Ye zyada tar hospitality ke liye hai; AGCM guidelines ka final text check karein.
- **AI Act Art. 50** (2 Aug 2026 se): AI summary par "AI-generated" label hona chahiye. Mojooda label check karein.

## Tajweez-shuda tarteeb

- **Sprint 1 (1-2 hafte):** A1 se A8 tak saare blockers.
- **Sprint 2:** i18n FR/IT/DE/Urdu, review translation, review sort/filters, Q&A.
- **Sprint 3:** signed invites, WhatsApp/email requests, Pakistan seller trust profiles, unboxing reviews.
- **Sprint 4:** PWA/push, full-text search, product follow/wishlist, widgets pricing, Google feed ki tayyari.

## Sources

- **Competitors:** judge.me/pricing, capterra Trustpilot, bazaarvoice.com/pricing, business.trustedshops.de, support.google.com/merchants/answer/6059553, aboutamazon.com (AI review highlights), beautyindependent.com (Flip shutdown).
- **Fake reviews aur consumer trust:** brightlocal.com (fake reviews 2025).
- **Pakistan:** profit.pakistantoday.com.pk (Visa study, Jun 2026), trade.gov (Pakistan e-commerce).
- **Qanoon:** eur-lex DSA 2022/2065 aur Omnibus 2019/2161, transparency.dsa.ec.europa.eu, cnil.fr (sanctions 2025, cookies recommendation Jan 2026), ntplusdiritto.ilsole24ore.com (Legge PMI 34/2026), goodwinlaw.com (AI Act Art. 50), ftc.gov (consumer review rule), affiliate-program.amazon.com (operating agreement), CMA208 (UK fake reviews guidance), sbp.org.pk (Apr 2026).

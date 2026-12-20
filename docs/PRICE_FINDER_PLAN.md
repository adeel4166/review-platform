# Price Finder, version 1: text + photo search with store links

Faisla (20 Dec 2026): pehla version bina marketplace API aur bina scraping ke. Live prices baad mein.

## User ko kya milega

1. `/shop` se "Find anything" page (`/find`), public.
2. Naam likhein ya product ki photo dein.
3. Photo par AI batata hai: item type, brand, model, search words. User words edit kar sakta hai.
4. Results do hisson mein:
   - **Hamare reviews:** platform ke apne matching products (rating, compare).
   - **Stores par dekhein:** Amazon, eBay, Walmart ke buttons jo wahan ka search kholte hain. Filter: konsa store.
5. Affiliate disclosure buttons ke saath.

**V1 mein nahi:** doosre stores ke products, price, rating, reviews ya sales hamare page par. Stores ka price compare bhi nahi.

## Tasks

| # | Kaam | Files | Ho gaya jab |
|---|---|---|---|
| F1 | Store search links: `storeSearchLinks(q, tags)`; Amazon link par admin tag (`effectiveAffiliateTags` + `withAffiliateTag`) | `server/store-links.ts` + test | Query encode hoti hai, Amazon par tag lagta hai, baqi links saaf |
| F2 | Photo pehchan: `identifyProduct(image)` Gemini se, JSON jawab zod se check | `server/find/identify.ts` + test (fake fetch) | Theek jawab parse ho; key na ho ya 429 par saaf error |
| F3 | `POST /api/find/identify` (multipart, rate limit, CSRF origin check) | `app/api/find/identify/route.ts` | Sirf JPEG/PNG/WebP, max 5 MB; photo save ya log nahi hoti |
| F4 | `/find` page: search box, photo upload, hamare matches (`listProducts` + `searchTerms`), store buttons + filter | `app/find/page.tsx`, `components/find/*`, i18n keys | Phone par theek; khali result par bhi store buttons |
| F5 | `/shop` se entry, Shop mode mein `/find` | `app/shop/page.tsx`, `components/shell/{mode,nav}.ts` | Switch Shop par rehta hai |
| F6 | Android app mein yahi screen | mobile repo, `features/find` | Web ke baad, alag kaam |

Tarteeb: F1, F2, F3, F4, F5. F6 baad mein.

## Zaroorat

- `GEMINI_API_KEY` server par (photo search ke liye). VPS `.env.vps` mein hai ya nahi, check karna hai; `docker-compose.vps.yml` web ko pass karta hai ya nahi, ye bhi.
- Amazon tag pehle se `/admin/affiliate` se chalta hai.
- eBay Partner Network aur Walmart affiliate IDs abhi nahi: links bina tag ke chalenge. IDs milen to F1 mein add.
- Koi database migration nahi.

## Hifazat

- Photo sirf Gemini ko bheji jati hai; page par ye likha ho.
- Guest ke liye photo search par sakht rate limit (AI ka kharcha).
- AI ka jawab sirf text hai: links hum khud banate hain, AI ka diya URL istemal nahi hota.

## Baad ke versions

- **V2:** eBay Browse API (approval ke baad) se live prices, eBay ka data alag block mein.
- **V3:** Amazon Creators API (30 din mein 10 sales ke baad); compare karte waqt Amazon ki sab se kam price dikhana lazmi; cache 1 ghanta.
- Banane se pehle official terms dobara parhein.

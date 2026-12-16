# 492 Strike

Counter-Strike 1.6 ruhidagi brauzer o'yini. Birinchi shaxs ko'rinishi, 3 ta botga qarshi jang, raund tizimi, xarid menyusi, radar va telefon uchun sensorli boshqaruv. Barcha grafika, tovush va xarita kodi o'zimizniki — CS fayllari yoki logotiplari ishlatilmagan. Tashqi kutubxonalar va internet talab qilinmaydi.

**Onlayn o'ynash:** https://sherzodfayzullayev770-cmd.github.io/492-strike/

## Xususiyatlar

- **Birinchi shaxs (raycasting):** ekranning pastida qurol, nishon, otish, muzzle flash, qayta o'qlash animatsiyasi.
- **2 jamoa:** siz CT yoki T bo'lib o'ynaysiz, qarshi jamoada 3 ta bot bor. Har bir botning HP si, quroli va o'z yo'l topish mantiqi (A* + waypoint kataklari) bor.
- **Xarita:** 24×24 yopiq arena — qumtosh devorlar, yog'och qutilar va burchaklar.
- **Raundlar:** har raund yangi hayot va to'liq o'q bilan boshlanadi. Raundni yutgan jamoa ball oladi. 7 raundda birinchi bo'lgan jamoa o'yinni yutadi.
- **Qurollar:** Deagle (`1`) va AK-47 (`2`). Har birining zarari, otish tezligi, o'q soni va qayta o'qlash vaqti har xil. Boshga aniq o'q ikki barobar zarar beradi.
- **Xarid menyusi (`B`):** faqat raund boshidagi 6 soniyalik xarid vaqtida ochiladi. Deagle — $700, AK-47 — $2700.
- **Pul:** raund g'alabasi uchun +$3250, mag'lubiyat uchun +$1400, har bir o'ldirish uchun +$300.
- **HUD:** HP, o'qlar, pul, "CT 2 : 1 T" hisobi, raund taymeri, radar (kichik xarita), nishondagi bot nomi va HP si.
- **Ovoz:** Web Audio orqali sintez qilingan o'q, qayta o'qlash, zarba, o'lim, xarid va g'alaba/mag'lubiyat tovushlari. Alohida audio fayllar yo'q.
- **Interfeys:** to'liq o'zbekcha ("Boshlash", "Siz g'olib bo'ldingiz!", "Mag'lub bo'ldingiz!", "Qayta o'yin", "Hisob", "Pul").

## Boshqaruv

### Kompyuter

| Amal | Tugma |
| --- | --- |
| Harakat | `W` `A` `S` `D` (yoki strelka yuqori/past) |
| Qarash | Sichqoncha (oyna bosilganda kursor qulflanadi) |
| Otish | Sichqonchaning chap tugmasi (yoki `Space`) |
| Qayta o'qlash | `R` |
| Qurol almashtirish | `1` — Deagle, `2` — AK-47 |
| Xarid menyusi | `B` (faqat xarid vaqtida) |
| Pauza | `Esc` |

> Agar brauzer sichqonchani qulflamasa, qarash uchun sichqonchani bosib turib sudrang.

### Telefon (Freebuff Android va boshqa sensorli qurilmalar)

- **Chap tomon — joystick:** barmoqni bosib, kerakli tomonga suring. Yuqori — oldinga, pastga — orqaga, chap/o'ng — yon tomonga.
- **O'ng tomon — sudrash:** ekranning o'ng qismida barmoqni sudrab turing — qarash shu tomonga buriladi.
- **OTISH:** katta qizil tugma. AK-47 avtomat — bosib tursangiz uzluksiz otadi. Deagle — har bosishda bitta o'q.
- **QAYTA O'QLASH:** o'qni almashtirish.
- **QUROL:** Deagle va AK-47 o'rtasida almashish.
- **II (yuqori o'ng):** pauza.
- **XARID:** xarid vaqtida yuqori o'ngda paydo bo'ladi.

Telefonni **gorizontal** ushlab o'ynash qulayroq, lekin vertikal rejim ham to'liq ishlaydi.

## Xarita, raund va iqtisod qoidalari

- Raund boshida 6 soniya xarid vaqti: o'yinchi qimirlamaydi, xarid menyusi avtomatik ochiladi. Vaqt tugashi bilan jang boshlanadi.
- Jang 90 soniya davom etadi. Barcha botlarni yo'q qilsangiz — raund sizniki. Halok bo'lsangiz — raund botlarniki. Vaqt tugasa, umumiy HP ko'p bo'lgan jamoa yutadi.
- Birinchi raundda pulingiz $800: Deagle ($700) yetadi, AK-47 ($2700) uchun pul yig'ish kerak.
- G'olib raund uchun $3250, mag'lubiyat uchun $1400 olasiz. Har bir o'ldirish +$300.
- Har yangi raundda HP 100 ga qaytadi, o'qlar to'ladi, olingan qurollar saqlanadi.
- 7 raund yutgan jamoa g'olib bo'ladi. "Siz g'olib bo'ldingiz!" yoki "Mag'lub bo'ldingiz!" ekranida "Hisob" (o'ldirishlar, o'limlar, aniqlik, bosh otishlar, pul) ko'rsatiladi.

## Qurollar

| Qurol | Tugma | Narxi | Zarar (tana / bosh) | O'qlar | Otish | Qayta o'qlash |
| --- | --- | --- | --- | --- | --- | --- |
| Desert Eagle | `1` | $700 | 52 / 104 | 7 + 21 | Bir bosishda bir o'q | 1.5 s |
| AK-47 | `2` | $2700 | 34 / 68 | 30 + 90 | Avtomat | 2.25 s |

Botlar HP si — 100. Deagle 2 ta tana o'qi yoki 1 ta bosh o'qi bilan, AK-47 3 ta tana o'qi yoki 2 ta bosh o'qi bilan botni yiqitadi.

## Loyihani ishga tushirish

Internet shart emas. `index.html` ni brauzerda ochish kifoya. To'liq tekshirish uchun oddiy lokal server:

```bash
python3 -m http.server 3000
# keyin brauzerda: http://localhost:3000
```

Fayllar:

```text
index.html          — sahifa tuzilmasi (menyu, HUD, xarid, pauza, natija)
styles.css          — dizayn, kompyuter va telefon uchun moslashuv
favicon.svg         — sayt ikonkasi
js/core.js          — o'yin mantiqi: xarita, A*, koliziya, otish, botlar, raundlar, pul
js/audio.js         — Web Audio tovushlari
js/render.js        — raycasting renderer, teksturalar, bot spritelari, qurol, radar
js/game.js          — klaviatura, sichqoncha, sensorli boshqaruv, HUD va menyular
tests/core.test.cjs — mantiq testlari (Node)
```

## Testlar

```bash
node --test tests/core.test.cjs
```

15 ta test: xarita va yo'l topish, ko'rish chizig'i, xarid, qurol almashtirish, harakat va devorlarga urilish, Deagle/AK zarari, bosh otish, qayta o'qlash, botlarning o'q otishi va o'yinchini o'ldirishi, botlarning yo'l bo'ylab harakatlanishi, vaqt tugashi, to'liq 7 raundlik o'yin.

---

**SHERZOD FAYZULLAYEV CREATED**

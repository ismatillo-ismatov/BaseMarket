# BaseMarket — AI Agent va Arxitektura Qoidalari (GEMINI.md)

Sen **BaseMarket** (B2B sotuvchilar va ombor boshqaruvi platformasi, `Lider_crm` bilan integratsiyalashgan) loyihasida ishlayapsan. Har bir vazifada quyidagi qoidalarga qat'iy amal qilishing shart.

## 1. XAVFSIZLIK VA `.env` QOIDALARI (QAT'IY TAQIQ)
- **`.env` FAYLLARINI KO'RISH TAQIQLANADI:** `.env`, `backend/.env` yoki `frontend/.env` fayllarini o'qish, ochish, terminalga chiqarish yoki o'zgartirish qat'iyan man etiladi.
- **MAXFIY KOMANDALAR TAQIQLANADI:** Terminalda `cat .env`, `env`, `printenv` kabi maxfiy kalitlarni ko'rsatuvchi komandalarni ishga tushirma.
- **KOD ICHIDA PAROL YOZMA:** Hech qachon `SECRET_KEY`, baza parollari yoki `LIDER_CRM_API_KEY` kabi kalitlarni Python yoki TypeScript kodining ichiga to'g'ridan-to'g'ri yozma. Har doim `os.environ.get()` va `import.meta.env` ishlat. Yangi kalit kerak bo'lsa, faqat `.env.example` ga namunaviy nom bilan qo'sh.

## 2. `localStorage` VA SOXTA (FAKE) MA'LUMOTLAR TAQIQLANADI
- **`localStorage` ISHLATILMASIN:** Mahsulotlar, SKU qoldiqlari, sotuvchi balansi, tranzaksiyalar yoki sinxronizatsiya holatlarini hech qachon `localStorage` yoki `sessionStorage` da saqlama.
- **100% BACKEND ORQALI ISHLASH:** Frontendda ko'rinadigan har bitta raqam va ro'yxat to'g'ridan-to'g'ri Django REST API endpointlaridan (`axios` / `@tanstack/react-query` orqali) kelishi shart.
- **FAKE / MOCK DATA YO'Q:** React komponentlari (`OverviewSection`, `ProductsSection`, `WarehouseSection`, `FinanceSection`, `LiderSyncSection`) ichida soxta massivlar yoki tayyor yolg'on raqamlar yozma. Agar bazada ma'lumot bo'lmasa, bo'sh holatni (Empty state) ko'rsat.

## 3. LOYIHA ARXITEKTURASI VA PORTLAR
- **Docker Compose:** Loyiha nomi `base_market`.
- **Backend (`backend/` — servis nomi: `base_market`):** Python 3.12, Django 5.2, DRF, SimpleJWT, Celery, Redis (`6380:6379`), PostgreSQL 17 (`5433:5432`). Tashqi port: `8001:8000`.
- **Frontend (`frontend/`):** React 18, Vite, TypeScript, Tailwind CSS, `shadcn/ui`. Tashqi port: `5174:5173`. Barcha API so'rovlar `VITE_API_URL` (`http://localhost:8001/api`) ga boradi.
- Foydalanuvchi bilan har doim **o'zbek tilida** aniq va tushunarli muloqot qil.

মাহিম এগ্রো রংপুর — ইনস্টলযোগ্য অফলাইন হিসাব অ্যাপ

এই ফোল্ডারের ফাইলগুলো একটি ওয়েব হোস্টিংয়ে আপলোড করলে অ্যাপটি চালু হবে।
এটি PWA: প্রথমবার ইন্টারনেট দিয়ে খুলে হোম স্ক্রিনে Install / Add to Home Screen করতে হবে।
তারপর ক্যাশ করা অ্যাপ অফলাইনে খুলবে এবং IndexedDB-তে হিসাব সেভ করবে।

গুরুত্বপূর্ণ: এই ZIP নিজে থেকে আপনার GitHub/Netlify/Supabase অ্যাকাউন্টে প্রকাশিত হয়নি।
প্রকাশ করতে নিচের কাজগুলো করুন:
1) GitHub-এ নতুন repository তৈরি করুন, যেমন mahim-agro-rangpur-app।
2) ZIP extract করে ভেতরের সব ফাইল repository-র root-এ upload করুন।
3) Settings > Pages > Deploy from a branch > main > /(root) > Save দিন।
4) তৈরি হওয়া GitHub Pages HTTPS লিংক মোবাইল Chrome-এ খুলুন।
5) Chrome menu (⋮) > Add to Home screen / Install app চাপুন।

Supabase ক্লাউড সিঙ্ক সেটআপ:
1) Supabase-এ নতুন project তৈরি করুন।
2) Project Settings > API থেকে Project URL ও anon/public key নিন।
   কখনো service_role/secret key অ্যাপে বসাবেন না।
3) SQL Editor-এ নিচের SQL একবার চালান:

create table if not exists public.farm_records (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.farm_records enable row level security;
create policy "Users can read own farm records"
on public.farm_records for select to authenticated
using (auth.uid() = user_id);
create policy "Users can insert own farm records"
on public.farm_records for insert to authenticated
with check (auth.uid() = user_id);
create policy "Users can update own farm records"
on public.farm_records for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
create policy "Users can delete own farm records"
on public.farm_records for delete to authenticated
using (auth.uid() = user_id);

4) অ্যাপের ব্যাকআপ ট্যাবে Project URL, anon/public key, ইমেইল ও পাসওয়ার্ড দিন।
5) সেটিংস সেভ > অ্যাকাউন্ট তৈরি > ইমেইল যাচাই প্রয়োজন হলে যাচাই > লগইন।
6) ইন্টারনেট থাকলে এখনই সিঙ্ক চাপুন। পরে অনলাইনে ফিরলে অ্যাপ স্বয়ংক্রিয়ভাবে সিঙ্কের চেষ্টা করবে।

ডেটা ও হিসাবের নিয়ম:
- গরুর ক্রয়মূল্য গরু যোগ করার সময় লিখলে সেটি ক্রয় ব্যয় হিসেবে এন্ট্রি হয়।
- গরু বিক্রয়, অন্যান্য আয়; খাদ্য, চিকিৎসা, ক্রয় ও অন্যান্য ব্যয় হিসেবে গণনা হয়।
- দুধ উৎপাদন লিটার হিসেবে নথিভুক্ত হয়, নিজে থেকে নগদ আয় নয়।
- দুধ বিক্রির টাকা “অন্যান্য আয়” হিসেবে লিখুন।
- প্রজনন/বাচ্চার তথ্য নোটে লিখুন; খরচ থাকলে আলাদা খাদ্য/চিকিৎসা/অন্যান্য ব্যয় এন্ট্রি দিন।
- গরুপ্রতি রিপোর্ট পেতে প্রতিটি এন্ট্রিতে সংশ্লিষ্ট গরু নির্বাচন করুন।
- প্রতিদিন অ্যাপ খুললে আজকের আয়, ব্যয়, নিট ও দুধের পরিমাণ দেখাবে।

সতর্কতা:
- এটি প্রথম সংস্করণ। বাস্তব হিসাবের জন্য নিয়মিত JSON ব্যাকআপ রাখুন।
- ব্রাউজারের site data মুছে ফেললে সিঙ্ক না হওয়া স্থানীয় ডেটা হারাতে পারে।
- একই সময়ে একাধিক ডিভাইসে একই রেকর্ড সম্পাদনা করলে শেষ আপডেটের ভিত্তিতে সিঙ্ক হয়।
- গরুর বিক্রয় এন্ট্রি গরুকে বিক্রিত হিসেবে চিহ্নিত করার ফিচারটি পরবর্তী সংস্করণে আরও পরিমার্জন করা যেতে পারে।

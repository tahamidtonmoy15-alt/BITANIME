# BitAnime Pro v150.7 — Google Drive Cloud Setup (বাংলা)

এই সংস্করণে Cloud upload ও playback চালু করতে অ্যাপের কোডের বাইরে Google Cloud Console-এ একবার OAuth setup করতে হবে। Google account-এর password বা access token কাউকে দেবেন না।

## 1. Google Cloud project তৈরি/নির্বাচন
1. নিজের Google account দিয়ে Google Cloud Console খুলুন: https://console.cloud.google.com/
2. একটি project তৈরি করুন বা নিজের আগে থেকে থাকা project নির্বাচন করুন।
3. **APIs & Services → Library** থেকে **Google Drive API** Enable করুন।
4. **Google Auth Platform → Branding**-এ অ্যাপের নাম `BitAnime Pro` দিন এবং প্রয়োজনীয় contact তথ্য পূরণ করুন।
5. **Audience** যদি Testing অবস্থায় থাকে, যে Google account দিয়ে অ্যাপে Drive ব্যবহার করবেন সেটিকে Test users-এ যোগ করুন।

## 2. Android OAuth client তৈরি
1. **Google Auth Platform → Clients → Create Client** নির্বাচন করুন।
2. Application type হবে **Android**।
3. Package name হুবহু লিখুন: `com.bitanime.pro`।
4. SHA-1 fingerprint দিতে হবে যে Release APK দিয়ে ফোনে BitAnime install/update করবেন, তার signing certificate থেকে।
5. একই package name এবং Release certificate-এর SHA-1 ব্যবহার করুন। Debug APK-এর SHA-1 আলাদা; GitHub Actions-এর অস্থায়ী Debug signing key দিয়ে Cloud OAuth পরীক্ষা নিশ্চিত নয়। তাই Drive upload/stream পরীক্ষা একই Release signing key দিয়ে তৈরি Release APK-তে করুন।

Release certificate-এর SHA-1 কম্পিউটারে বের করার উদাহরণ (keystore path ও alias নিজের জানা মান দিয়ে পূরণ করবেন):

```bash
keytool -list -v -keystore <release-keystore-file> -alias <release-key-alias>
```

**Keystore, password, alias বা Base64 key এখানে বা public GitHub-এ পাঠাবেন না।** Keystore ZIP-এর মধ্যে রাখা হয়নি। একই signing key-এর সুরক্ষিত কপি আগে থেকেই থাকতে হবে, নইলে v150.6 ইনস্টলের ওপর signed OTA update হবে না।

## 3. GitHub Actions release signing
GitHub repository-তে **Settings → Secrets and variables → Actions** থেকে এই চারটি protected secret আগে থেকে ব্যবহৃত একই release key দিয়ে সেট করতে হবে:

- `KEYSTORE_BASE64`
- `KEYSTORE_PASSWORD`
- `KEY_ALIAS`
- `KEY_PASSWORD`

Keystore-এর Base64 value নিজের PC-তে তৈরি করে Secret field-এ সরাসরি দিন; chat, source ZIP বা repository-তে দেবেন না।

## 4. অ্যাপের মধ্যে ব্যবহার
1. BitAnime Pro খুলে **Downloads → Cloud Sync** যান।
2. **Connect Drive** চাপুন এবং নিজের Google account-এ অনুমতি দিন।
3. **Upload Videos** চাপুন; Android file picker-এ একসঙ্গে সর্বোচ্চ 100টি video নির্বাচন করুন।
4. ফাইলের নামের মধ্যে Anime title ও episode pattern রাখুন, যেমন:
   - `Frieren S01E01.mkv`
   - `Frieren Season 1 Episode 02.mp4`
   - `Frieren EP 03.mkv` (এ ক্ষেত্রে Season 1 ধরা হবে)
5. Upload হলে অ্যাপ Google Drive-এ এই folder layout তৈরি/ব্যবহার করবে:
   `BitAnime Cloud / Frieren / Season 01`
6. **Sync Library** চাপলে BitAnime-managed Cloud episode তালিকায় আসবে। আপনার Anime Library-তে একই title থাকতে হবে, তাহলেই Detail থেকে episode চালানো যাবে।

## 5. Privacy ও সীমা
- অ্যাপ শুধু `drive.file` scope চায়; আপনার Drive-এর সব unrelated file scan করার অনুমতি নেয় না।
- অ্যাপের তৈরি Cloud files private থাকে; code কোনো `anyone`/public permission তৈরি করে না।
- একই BitAnime Cloud Library-তে একই Anime + Season + Episode key থাকলে duplicate upload skip হয়। অন্য Drive folder-এর একই নামের ফাইল এই scope-এ দেখা যাবে না।
- বড় file 8 MiB resumable chunk-এ upload হয়; upload চলাকালে অ্যাপ খোলা ও নেটওয়ার্ক সচল রাখুন। অ্যাপ force-close/restart হলে বর্তমান upload session resume তথ্য হারাতে পারে।
- Cloud playback-এ video Drive থেকেই native Media3 player-এ stream হয়। Offline copy আলাদা, ঐচ্ছিক কাজ।

## 6. পরীক্ষা
Debug APK দিয়ে সাধারণ UI/player পরীক্ষা করা যাবে। Google Drive OAuth, bulk upload ও streaming পরীক্ষা পরিচিত একই Release signing key দিয়ে তৈরি Release APK-তে করুন; OAuth Android client-এর SHA-1 সেই Release certificate-এর সঙ্গে মিলতে হবে। Debug APK-কে existing signed installation-এর OTA replacement ধরে নেবেন না।

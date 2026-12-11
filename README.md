# Otomatik Doldur

Ekranda görünen yazıyı (kelime ya da şifre) kendisi bulan, aşağıdaki kutuya yazan ve **Tamam** düğmesine basan bir Chrome / Edge / Brave eklentisi.

## Kurulum

1. Bu depoyu ZIP olarak indirip bir klasöre çıkarın (Code → Download ZIP).
2. Tarayıcıda `chrome://extensions` adresini açın (Edge'de `edge://extensions`).
3. Sağ üstten **Geliştirici modu**nu açın.
4. **Paketlenmemiş öğe yükle** düğmesine basıp çıkardığınız klasörü seçin.

## Kullanım

Programın açık olduğu sayfada eklenti simgesine tıklayıp **Başlat**'a basın. Sonrası otomatik:

1. Ekrandaki en belirgin ve yeni değişen yazıyı bulur.
2. Yazı harf harf geliyorsa tamamlanmasını bekler.
3. En yakın yazı kutusuna yazar.
4. **Tamam** (veya OK) düğmesine tıklar.

Sayfanın sol altında okunan yazıyı gösteren küçük bir şerit çıkar.

## Ayarlar

- **Bekleme süresi:** Yazı bu kadar milisaniye değişmezse tamamlanmış sayılır.
- **Harf arası bekleme:** 0 ise anında yazar, değer girilirse harfleri tek tek yazar.
- **Önce temizle:** Yazmadan önce kutunun içini boşaltır.
- **Tamam'a tıkla / düğme yazısı:** Hangi düğmeye basılacağını belirler (`tamam|ok` gibi).
- **Elle seçim (gelişmiş):** Otomatik yanlış yeri bulursa yazıyı, kutuyu ve düğmeyi elle gösterebilirsiniz. Seçimler site başına kaydedilir.

## Dosyalar

- `manifest.json`: eklenti tanımı
- `content.js`: sayfada çalışan ana kod
- `popup.html`, `popup.js`: eklenti penceresi

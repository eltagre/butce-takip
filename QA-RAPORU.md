# Bütçem nihai kalite kontrolü

14 Aralık 2026, İstanbul. Canlı sürüm 9.0.6, commit `af3c9d7d58c028148e44da33635883d8ce8bf51d`. Çalışma alanındaki 9.0.7 yayın adayı yerel olarak test edildi. Tam kabul ve yayın onayı açık.

## Hata ve tekrar test kayıtları

| Modül | Test edilen özellik | Kullanıcı işlemi | Beklenen sonuç | İlk gerçek sonuç | İlk durum | Sorun ve düzeltme | Tekrar test | Ölçüm | Kanıt |
|---|---|---|---|---|---|---|---|---|---|
| İşlemler | Sekmeler arası kayıt bütünlüğü | Aynı misafir oturumunda iki sekme açıp her birinde 100 TL gider kaydet ve yenile | İki gider de görünür | Canlı 9.0.6'da yalnızca ikinci gider kaldı | Başarısız, P0 | Eski sekme tüm defteri ezebiliyordu. 9.0.7 son kaydedilen tabanla yeni depolama içeriğini karşılaştırıp işlem değişikliklerini birleştiriyor. | İki kayıt korundu. Bir sekmede silinen gider diğer sekmenin yeni girdisiyle geri gelmedi. Üç tarayıcı profili geçti. | Senaryo masaüstü yaklaşık 2 s | `qa-audit.spec.js`, önce/sonra test çıktıları |
| İşlemler | Büyük liste ve filtre | 5.000 gideri yükle, İşlemler'e geç, ikinci sayfayı aç ve son kaydı ara | Kayıt tüm sonuçlarda aranabilir ve ana iş parçacığı kısa süre meşgul olur | Tüm kayıtlar bir kerede çizildi, gezinme 572–820 ms sürdü | Başarısız, P2 | 100 satırlık sayfalama eklendi. Özetler, arama ve toplu işlemler tam filtre kümesini kullanıyor. | İkinci sayfa 50 sayfadan 2. sayfa olarak göründü. Arama son kaydı tek sonuç olarak buldu. | Çizim 179–236 ms → 16–19 ms, gezinme 572–820 ms → 44–72 ms | `qa-audit.spec.js`, `performance.json` |
| Özet | Ay etiketi kontrastı | Açık temada 390 px genişlikte seçili ayı oku | Ay, koyu kartta kolay okunur | Soluk gri etiket | Başarısız, P2 | Kimlik seçicisindeki gri renk kaldırıldı, mevcut kart rengi uygulandı. | Aralık 2026 etiketi açık renkle okunur göründü. | Görsel | Önce/sonra `390-summary.png` |

İki sekme testi, her iki sekme de ilk kayıttan önce açılmışken sıralı kaydetmeyi kapsar. Gerçekten eşzamanlı depolama yazıları ve finans defteri dışındaki bütün kayıt türleri için kapsamlı yarış testi tamamlanmadı. Canlı deneme ayrı, oturum açılmamış tarayıcı bağlamında yapıldı. Tarayıcı bağlamının kapanmasıyla deneme kayıtları silindi.

## Modül kayıtları

Süre sütunundaki tire, özelliğin ayrı olarak zamanlanmadığını gösterir. Kanıt sütunundaki dosyalar `tests/` içindedir. Alt özelliklerin varlığı, başarılı çalışma kanıtı olarak kullanılmadı.

| Modül | Test edilen özellik | Kullanıcı işlemi | Beklenen sonuç | Gerçek sonuç | İlk durum | Sorun / düzeltme | Tekrar test | Süre | Kanıt |
|---|---|---|---|---|---|---|---|---|---|
| Hesap ve başlangıç | Misafir karşılama, tercihler, tema, hesap ayrımı | Canlıda ilk açılışı tamamla. Testte tema ve modül değiştir, sentetik hesap değiştir. | Yeni kullanıcı girebilir ve defterler ayrıdır. | Misafir ve sentetik oturum testleri geçti. | Kısmen doğrulandı | Gerçek e-posta doğrulama, parola sıfırlama ve oturum yenileme tamamlanmadı. | Yerel kapsam geçti. | — | `application.spec.js`, canlı tarayıcı |
| Özet | Gelir, gider, net, boş görünüm | Öğrenci verisini aç ve 390 px görünümü incele. | 25.000 − 12.000 = 13.000 TL. | Değerler göründü. Ay etiketinde kontrast sorunu bulundu. | Düzeltildi ve tekrar doğrulandı | Ay etiketi düzeltildi. | Geçti. | — | `qa-audit.spec.js` |
| İşlemler | Gider girişi, silme, arama, büyük liste | İki sekmede formdan giriş yap, sil ve arat. | Kayıtlar korunur ve arama isabetlidir. | Canlıda veri kaybı, adayda iki kayıt ve doğru silme. | Düzeltildi ve tekrar doğrulandı | P0 ve P2 yukarıda. | Geçti. | Yukarıda ölçüldü. | `qa-audit.spec.js` |
| Bütçe | Dönem limiti, kategori aşımı | Bütçeyi ve kategori limitini düzenle. | 20.000 − 12.000 = 8.000 TL ve aşım uyarısı. | Kalan ve kategori uyarısı doğrulandı. | Başarılı | — | Geçti. | — | `final-workflows.spec.js`, `qa-audit.spec.js` |
| Hesaplar | Hareketler, transfer geçmişi ve arşiv | Hesaba bağlı işlem gir, arşivle ve yedek al. | Bağlantı ve geçmiş korunur, transfer toplamı değiştirmez. | Yerel testler geçti. | Kısmen doğrulandı | Tüm hesap türleri için tam akış açık. | Geçti. | — | `final-workflows.spec.js`, `finance.test.cjs` |
| Düzenli işlemler | Takvim ve kısa aylar | Başlangıç ve bitiş sınırlarıyla tekrar üret. | Geçersiz gün ve kapsam dışı tekrar oluşmaz. | Hesaplama testi geçti. | Kısmen doğrulandı | Tüm tekrar seçenekleri tarayıcıda denenmedi. | Geçti. | — | `finance.test.cjs` |
| Birikim hedefleri | Bağlı hedef ve ilerleme | Hedef oluştur, katkıyı ve vadeyi denetle. | Katkı ve kalan süre doğru. | Yerel form ve hesaplama testleri geçti. | Kısmen doğrulandı | Tüm para birimleri ve tamamlama akışı açık. | Geçti. | — | `final-workflows.spec.js`, `finance.test.cjs` |
| Borç ve kredi | Kredi tablosu, erken ödeme | Kredi formunu ve hesap motorunu çalıştır. | Vade, anapara ve kuruş yuvarlaması doğru. | Yerel testler geçti. | Kısmen doğrulandı | Gerçek ödeme sınıflandırmasının tam akışı açık. | Geçti. | — | `final-workflows.spec.js`, `finance.test.cjs` |
| Kredi kartı | Harcama ve ödeme muhasebesi | Ayrı bir tarayıcı akışı çalıştırılmadı. | Ödeme harcama toplamını artırmaz. | Kanıt yok. | Test edilemedi | Tam kart akışı açık. | Açık. | — | — |
| Pasif gelir | Tahmini kira | Kira planı gir ve defteri kontrol et. | Tahmini kayıt deftere gerçekleşmiş gelir olarak düşmez. | Tahmini etiketi ve defter ayrımı doğrulandı. | Kısmen doğrulandı | Temettü ve gerçekleşen gelir akışlarının tümü açık. | Geçti. | — | `v9.spec.js` |
| Fiş OCR | Gerçek OCR, miktar, indirim ve doğrulama | Termal yazı benzeri ve döndürülmüş PNG okut, düzenle, kaydet. | Miktar × fiyat ve fiş toplamı eşleşir. | Tesseract ve tarayıcı doğrulaması geçti. | Başarılı | — | Geçti. | OCR testi yaklaşık 4 s, yerel sentetik PNG | `receipt-ocr.test.cjs`, `application.spec.js` |
| Alışveriş | Ürün arama, sepet, düzenleme, silme | Ürün ara, özel aralık seç, fiş düzenle ve sil. | Sabit miktar endeksi ve bağlı gider tutarlı. | %25 tarayıcı örneği ve beş fişli birim testi geçti. | Kısmen doğrulandı | Canlı hesapla resmî TÜFE kıyası tamamlanmadı. | Geçti. | — | `v9.spec.js`, `finance.test.cjs` |
| Ekstre ve veri | CSV, mükerrer kayıt, yedek, geri yükleme, PDF rapor | CSV içe aktar, dışa aktar, yedekten dön ve PDF rapor üret. | Tekrar işaretlenir; silinen plan geri gelmez. | Yerel testler geçti. | Kısmen doğrulandı | PDF ve Excel ekstre içe aktarmanın tam akışları açık. | Geçti. | — | `release-v9.spec.js`, `v9.spec.js` |
| Varlık genel bakışı | Varlık dağılımı ve boş durum | Boş portföyde ekranı aç, manuel varlık ekle. | Boş durum açıklanır, toplam değişir. | Görsel ve yerel akış doğrulandı. | Kısmen doğrulandı | Reel servet geçmişinin bütün kontrolleri incelenmedi. | Geçti. | — | `application.spec.js`, `1366-assets.png` |
| Portföy | Arazi, mevduat, işlem ve yatırım hesapları | Manuel sınıflar ekle; nakit girişleri ve değerlemeyi test et. | Varlık sınıfları ve getiri ayrımı korunur. | Yerel testler geçti. | Kısmen doğrulandı | Tüm varlık türleri ve canlı fiyat sağlayıcıları açık. | Geçti. | — | `application.spec.js`, yatırım motoru testleri |
| Mevduat | TCMB arşivi, yenileme, stopaj, oran koruması | 100.000 TL ile 1, 3 ve 5 yıllık arşiv verisini hesapla; banka oranı alanını kontrol et. | Tarihli gözlemler ve bağımsız hesap eşleşir. | Arşiv ve tarayıcı testleri geçti. | Kısmen doğrulandı | Canlı kimlikli EVDS çağrısının bu turdaki sonucu açık. | Geçti. | — | `evds-deposit.test.cjs`, `application.spec.js` |
| Performans | Tarihçe isteği, eksik veri | İstekten tarih ve işlem yeri kontrolü yap. | Tarih aralığı kullanılır, yanlış işlem yeri reddedilir. | Test geçti. | Kısmen doğrulandı | Hızlı varlık değişimi ve gecikmiş yanıtın tüm hallerine kanıt yok. | Geçti. | — | `application.spec.js` |
| Backtest | Tarihli katkı, reel/FX ölçüleri | Aynı tarihler ve katkılarla model çalıştır. | Katkılar kendi gününe çevrilir; grafik sonu sonuçla eşleşir. | Motor ve tarayıcı testleri geçti. | Başarılı | — | Geçti. | — | `application.spec.js`, yatırım motoru testleri |
| Karşılaştır | Birden fazla seri, eksen ve ortak motor | Backtest ile aynı varsayımları uygula ve ölçü değiştir. | Aynı sonuç ve doğru grafik etiketleri. | Yerel etkileşim testleri geçti. | Kısmen doğrulandı | Tüm senaryo CRUD ve temasal görsel denetim açık. | Geçti. | — | `application.spec.js` |
| Simülasyon | Nominal/reel projeksiyon | Projeksiyon aracını ve klavye denetimini çalıştır. | Nominal ve reel değerler ayrılır. | Yerel testler geçti. | Başarılı | — | Geçti. | — | `v9.spec.js`, `finance.test.cjs` |
| Finansal sağlık | Eksik veri | Gerekli girdiler olmadan değerlendirme aç. | Bilinmeyenler sahte puan üretmez. | Boş veri testi geçti. | Kısmen doğrulandı | Aile profiliyle bütün alt puanlar açık. | Geçti. | — | `v9.spec.js`, `finance.test.cjs` |
| Analiz | Bütçe ve boş geçmiş | Analizi eksik veriyle aç ve örnek bütçeyi kontrol et. | Veri eksikliği metinle gösterilir. | Yerel test geçti. | Kısmen doğrulandı | Uzun geçmişin tüm analizleri açık. | Geçti. | — | `v9.spec.js`, `final-workflows.spec.js` |
| Servet konumu | Tahmin eşiği ve eksik kur | UBS tahmin eşiklerini ve eksik kur yolunu çalıştır. | Eksik kurda uydurma yüzdelik hesaplanmaz. | Hesaplama testi geçti. | Kısmen doğrulandı | Kişisel/hane karşılaştırması ve canlı API akışı açık. | Geçti. | — | `finance.test.cjs` |

## Performans, ortam ve kanıt

- Windows üzerinde Playwright Chromium (masaüstü ve Pixel emülasyonu) ve WebKit (iPhone emülasyonu). Fiziksel cihaz testi yapılmadı. Yerel ölçümde uygulama `127.0.0.1` üzerinden servis edildi. İşlem metrikleri, tek 5.000 satırlık sentetik veri seti ve tek ölçüm döngüsünü temsil eder. Bunlar yüzdelik teslim süreleri değildir.
- Görsel matris 360, 390, 768, 1024, 1366 ve 1920 piksel genişlikte beş ana görünümü kontrol eder. 390 ve 1366 piksel için tam sayfa ekran görüntüleri alınır. Envanter, görünür düğme, form kontrolü, sekme ve açılır başlıkları JSON olarak listeler. Alt diyaloglar ve grafiklerin tamamı için birebir görsel kayıt henüz tamamlanmadı.
- Performans ve görüntü çıktıları, yerel Playwright test çıktı dizinine yazılır. Ölçülen yüzeylerde uygulama hatası veya sayfa taşması bulunursa test başarısız olur. Yerel yeniden çalıştırma için `npm test` ve `npx playwright test tests/qa-audit.spec.js` kullanılır.
- Üretimde salt okunur Supabase politika metaverisi kontrolünde sekiz Bütçem tablosunda RLS açık bulundu. Uygulamanın yerel hesap ayrımı ve sentetik senkronizasyon testleri geçti. İki gerçek test hesabıyla uçtan uca yetki ve cihazlar arası senkronizasyon kanıtı tamamlanmadı. Kullanıcı tablolarından kayıt okunmadı ve migration yapılmadı.
- İlk kez kullanan ve öğrenci profili için yerel kanıt üretildi. Yatırımcı için arşiv verisi ve sentetik sağlayıcı ile parçalı kanıt mevcut. Aile profili ve 25 adımlı sunumun tek oturumda kesintisiz provası tamamlanmadı. Yoğun veri profili yalnızca işlem tablosu için ölçüldü. Gerçek e-posta, API kotası, uzun oturum bellek profili ve fiziksel ekran klavyesi açık.
- Son regresyon 54 Node testi ve 91 tarayıcı çalıştırması başarılı. Tarayıcı tanımlarında iki atlama var. WebKit PDF üretemiyor, altı genişlik matrisi mobil Chromium'da tekrarlanmıyor. Toplam 85 test tanımı, 147 çalıştırma, 145 başarılı, 2 atlanan ve 0 başarısız. Modül matrisindeki 23 satırın 22'sinde en az bir işlev doğrulandı. Tekil kontrol envanterinin kapsama oranı çıkarılmadı.
- Son turda Intel Core i5-14450HX üzerinde ilk yerel açılış 300–345 ms, ölçülen normal gezinmeler en çok 187 ms sürdü. 5.000 satırda kaydetme ve yeniden çizim 20–24 ms, listeye geçiş 67–98 ms, arama 36–49 ms sürdü. Aynı senaryonun düzeltme öncesi gezinme aralığı 572–820 ms idi. Gerçek sağlayıcı, OCR ve eşitleme gecikmeleri bu sürelerin dışında.

## Kanıta dayalı puanlar

Her alanda beş ölçüt 20 puan değerinde. Tam doğrulama 20, kısmi doğrulama 10, açık ölçüt 0 puan. Puanlar yerel yayın adayının QA kanıtını gösterir.

| Alan | Puan | Ölçütler ve kanıt |
|---|---:|---|
| İşlevsellik | 70 | Defter ve bütçe 20, fiş ve yedek 20, yatırım 20, borç ve kart uçtan uca 10, gerçek hesap yaşam döngüsü 0 |
| Finansal hesaplama doğruluğu | 80 | Defter 20, fiş ve sabit sepet 20, tarihsel yatırım ve mevduat 20, reel projeksiyon 20, kart ödemesi ve kredi kullandırımının tam defter akışı 0 |
| Kullanım kolaylığı | 70 | Misafir başlangıcı 20, temel kayıt 20, büyük işlem listesi 20, alt form ve hata geri bildirimi 10, tam sunum provası 0 |
| Görsel tasarım | 70 | Genişlik matrisi 20, özet ve kontrast 20, ana sayfa ekran kanıtı 20, grafik ve tema matrisi 10, tüm alt pencereler 0 |
| Performans | 70 | Yerel açılış 20, gezinme 20, büyük liste 20, OCR ve harici istekler 10, uzun oturum belleği 0 |
| Mobil uyumluluk | 70 | Genişlikler 20, mobil Chromium 20, WebKit 20, dokunma ve grafik kapsamı 10, fiziksel cihaz ve klavye odak testi 0 |
| Veri güvenliği | 70 | Canlı RLS metaverisi 20, yerel hesap ayrımı 20, geri yükleme ve silme testi 20, senkronizasyon kapsamı 10, gerçek oturum yaşam döngüsü 0 |
| Veri tutarlılığı | 70 | İki sekmeli defter senaryosu 20, fiş ve bağlı gider 20, yatırım kartı ve grafik 20, sentetik eşitleme 10, gerçek çok cihaz ve eşzamanlı giriş 0 |
| Üniversite sunumuna hazırlık | 60 | Bütçe örneği 20, yatırım hesabı kanıtı 20, OCR ve rapor adımları 20, tek oturum tam prova 0, canlı aday doğrulaması 0 |

## Kabul durumu

Yeni sürüm için canlı yayın onayı verilmedi. Simüle edilen hesap ayrımı ve yerel regresyonun yanında gerçek e-posta, iki doğrulanmış test hesabıyla üretim senkronizasyonu ve eksik kullanıcı akışları için ayrı kanıt gerekiyor. Canlı 9.0.6 üzerinde tespit edilen çok sekmeli veri kaybı, yerel 9.0.7 adayında doğrulanan düzeltme ile karıştırılmamalı.


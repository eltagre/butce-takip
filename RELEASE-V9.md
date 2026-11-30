# Bütçem V9.0 yayın ve geri dönüş kontrolü

V9.0 yayın adayı PR #4'tür. PR #2'nin ortak işlem silme migration'ı aynı kimlikle PR #4'te yer alır. Hesap değiştirme ve yerel veri ayrımı PR #4'e uyarlanmıştır. PR #2'nin önceki arayüz ve OCR dosyaları güncel V8.7.4/V9 kaynaklarıyla çakışır. Yayın için PR #4 kullanılır. PR #2, V9 başarılı şekilde yayımlandıktan sonra yerini alan PR bağlantısıyla kapatılabilir.

## Üretim veritabanı hazırlığı

1. Güncel üretim veritabanı yedeğini Supabase'in [CLI yedekleme ve geri yükleme yöntemi](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) ile özel bir konuma al. Free planda yönetilen günlük yedek veya PITR bulunduğunu varsayma. Bağlantı dizesi ve döküm dosyası GitHub'a veya sohbet ortamına yüklenmemeli.
2. Yedeğin zamanını, erişim sahibini ve dosya bütünlüğünü kaydet. Ayrı bir test veritabanına geri yükleyip tablo ve RLS bütünlüğünü kontrol et. Üretime ait finans verilerini doğrulama çıktılarında paylaşma.
3. PR #4'ün güncel commit'ini ve CI durumunu kontrol et. Yerel PostgreSQL provası sentetik verilerle yapıldı. Test ortamında iki ayrı Supabase Auth oturumu ile okuma/yazma ayrımını, giriş sonrası eşitlemeyi, silmeleri ve V8 istemcisinin mevcut kayıtlarına erişimini doğrula.
4. Güvenli geri dönüş noktası doğrulandıktan sonra iki migration'ı zaman damgası sırasıyla uygula. SQL migration geçmişinde aynı kimlik varsa tekrar uygulama. Her iki migration da şema kontrollerini tek transaction içinde yapar. Migration sonrasında mevcut tablo/RLS durumunu, yeni tablonun RLS'ini ve tetikleyicileri doğrula. Çakışma veya beklenmeyen engelleme halinde GitHub Pages yayınını durdur.
5. PR #4'ü birleştir ve Pages dağıtımı tamamlandığında mevcut adreste sürüm ile service worker kontrolünü yap. Ayrı test hesaplarıyla masaüstü ve mobilde giriş, eşitleme, fiş ve hesaplamaları canlıda doğrula. Gerçek müşteri hesabında test işlemleri oluşturma.

## Geri dönüş

- Migration hatası durumunda başarısız SQL transaction'ının geri alındığını ve şema/erişim durumunu kontrol et. Önceki adım başarılı olduysa onun migration kaydını da doğrula.
- Web regresyonunda önce V8.7.4 kaynaklarını geri alan ayrı bir revert commit'i hazırla. Yeni bir cache kimliği ve service worker sürümüyle yayımla. Finans kayıtlarını, V9 revizyonlarını ve işlem silme işaretlerini veritabanında koru.
- Şema kaynaklı veri kaybı doğrulanırsa yazmaları durdur. Güncel üretimin ayrı yedeğini al. Önceki yedeği doğrudan üretimin üstüne yazmak, yedekten sonra girilen işlemleri kaybettirebilir. Geri yüklemeyi ayrı veritabanında incele ve üretimde yalnızca kayıp kayıtları doğrulanmış yöntemle uzlaştır.

# Bütçem V9.0 yayın ve geri dönüş planı

Yayın adayı PR #4'tür. PR #2'deki işlem silme migration'ı aynı sürüm ve içerikle PR #4'te bulunur. PR #4, PR #2'nin hesap ayrımı çalışmalarını içerir.

## Yayın sırası

1. Yayın onayını ve bakım penceresini kaydet. PR #4'ün son commit'ini, zorunlu CI kontrollerini ve dağıtım hedefini doğrula. V8.7.4'ün dağıtılan commit'ini ve service worker sürümünü geri dönüş referansı olarak kaydet.
2. Yayından hemen önce [Supabase yedekleme yöntemiyle](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) güncel üretim yedeğini özel erişim kontrollü bir konuma al. Free planda yönetilen yedek ve PITR kullanılabilirliğini proje ayarlarından doğrula. Yedek zamanını ve SHA-256 özetlerini kaydet. Gerekli Storage nesnelerini SQL yedeğine ek olarak güvenli biçimde koru. Yedek anı ile migration arasında yazma olursa yeni bir yedek al veya yazmaları bakım penceresinde durdur.
3. Güncel yedeği ağ bağlantısı ve yayımlanmış portu olmayan test veritabanına geri yükle. Yeni yedeğin sayımlarını, yabancı anahtarlarını ve kayıt değerlerini doğrula. Üç migration'ı burada aşağıdaki sırayla prova et. Önceki yedekteki 575 işlem ve 3 hesap yalnızca o anın referansıdır. Üretim için güncel yedeğin değerlerini kullan.
4. Üretimde migration geçmişini ve hedef nesneleri tekrar kontrol et. Beklenmeyen geçmiş veya şema farkında dur. Onaylanan yöntemle şu dosyaları sırayla uygula ve her başarılı adımı migration geçmişinde doğrula:
   - **20261126160912** · İşlem silme işaretleri ve kullanıcı politikaları.
   - **20261128005612** · V9 finans kayıtlarının eski istemci ve revizyon çakışmalarından korunması.
   - **20261208023946** · Gereksiz SQL yetkilerinin ve RLS olay tetikleyicisinin yürütme izninin kaldırılması.
5. Veritabanı kontrolleri geçtikten sonra PR #4'ü birleştir. GitHub Pages dağıtımını ve service worker güncellemesini doğrula. Ayrı test hesaplarıyla masaüstü ve mobilde giriş, eşitleme, oluşturma, silme ve eski verilerin erişilebilirliğini kontrol et. Test kayıtlarını temizle. Supabase Security Advisor'ı yeniden kontrol et. Sızıntıya uğramış parola koruması ayarı için ayrı karar al.

## Başarısızlık ve geri dönüş

- SQL hatasında sonraki migration'ı ve yayını durdur. Her dosya kendi transaction sınırına sahiptir. Hata alan transaction'ın geri alındığını, önceki başarılı dosyaların migration geçmişini ve verinin durumunu doğrula. Neden giderildikten sonra düzeltmeyi yeni bir yalıtılmış provada test et. İşlem silme işaretleri oluşmuşsa onları ve daha önce uygulanan güvenlik yetki düzeltmesini koru.
- Web regresyonunda onaylanan V8.7.4 istemci değişikliklerini ayrı bir revert commit'iyle geri al. Yeni bir service worker cache kimliği kullan. Hesaba bağlı yerel anahtarları ve silme işaretlerini anlayan bir istemciyi prova et. Bir önceki kodu tümüyle geri almak bu korumaları kaldırıyorsa uyumluluk düzeltmesini geri dönüş commit'ine dahil et.
- Veri kaybı doğrulanırsa yazmaları durdur ve olay anındaki üretimin ayrı yedeğini al. Yayın öncesi yedeği yalıtılmış bir veritabanına geri yükle. Yedekten sonra yazılan kayıtları, finans revizyonlarını ve tombstone'ları uzlaştırarak doğrulanmış bir ileri düzeltme hazırla. Uzlaştırmayı ve üretime müdahaleyi ayrıca onaylat.

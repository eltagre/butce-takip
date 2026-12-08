# Bütçem yatırım hesapları ve öğretim üyesi geri bildirimi

## Kök neden ve sayısal doğrulama

V8.7.4 Backtest ve Alternatif Evren aynı `v8Backtest` fonksiyonunu çağırıyordu. Alternatif Evren, ekrandaki dengeleme seçimini kullanmayıp `none` gönderiyordu. Tek varlıkta bu fark hesap sonucunu değiştirmez. Tek varlık için başka bir farklılık üretim oturumunda yeniden üretilemedi. Her iki ekranın paylaştığı veri katmanında iki doğrulanmış sorun vardı. Sağlayıcı isteği seçilen başlangıç ve bitiş tarihlerini göndermiyordu. Ayrıca yabancı para kapanışları tarihli kur dönüşümü olmadan TL olarak sunuluyordu. Düzenli katkılar yıllıklandırılmış getiriye dahil ediliyordu. Tekrarlanan sembollerde paylar birbirinin üzerine yazılabiliyordu.

Bağımsız örnek. 100.000 TL başlangıç, 100 USD → 110 USD fiyat ve 35 → 36 USD/TRY ile eski ham fiyat oranı 110.000 TL gösterir. Tarihli TL fiyatı 3.500 → 3.960 olduğundan doğru sonuç 113.142,86 TL’dir. Üç kapanışta 100 → 110 → 121 fiyat, 100.000 TL başlangıç ve ikinci kapanışta 10.000 TL ek yatırımla iki ekran 132.000,00 TL verir. Anaparaya göre kazanç %20 ve zaman ağırlıklı getiri %21’dir. Katkı zaman ağırlıklı getiriden ayrılır. Örnekler sentetiktir.

`investment-engine.js` her iki ekrana son değer, yatırılan anapara, komisyon, zaman ağırlıklı getiri ve çizilecek noktaları birlikte sağlar. İlk ve son geçerli ortak kapanış tarihleri yazılır. Otomatik günlük seride yedi günü aşan açıklanamayan boşlukta hesaplama durur. Yalnızca manuel gözlemlerden oluşan bir seri kendi sıklığında çizilir. Katkı ayın ilk ortak kapanışında gerçekleşir. Bir troy ons 31,1034768 gramdır. Kur yalnızca kapanış gününde veya en çok yedi gün önceki gözlemden gelir. Gelecek fiyatla boşluk doldurulmaz. Verilen gerçek kapanış dönemine ait kümülatif TÜFE ile reel ZAG hesaplanır. Sağlayıcı serisinin temettü ve bölünme politikası bu çalışma kapsamında garanti edilemediği için ayrıca temettü eklenmez veya sentetik düzeltme üretilmez.

`investment-chart.js` gerçek tarih aralıklarını SVG eksenine yerleştirir. Fare/dokunma ve klavye takibi, iki eksende hareketli etiket, çoklu seri, seçilebilir anapara, dönem seçme ve kaydırma/yakınlaştırma düğmeleri aynı hesap noktalarını kullanır. Görüntü aralığı sermaye veya katkıyı değiştirmez. Grafik ortak TL bazındadır. Yatırım senaryosu günleri uyuşmuyorsa diğer seride fiyat yok etiketi gösterilir.

## Fiyat kaynakları

Üretimdeki Supabase `market-data` fonksiyonu salt okunur incelendi. JWT doğrulaması etkin. Twelve Data geçmiş fiyat isteği tarih ve borsa filtresi kabul eder. Yeni istemci tarihleri gönderir, açık MIC koşulunda dönen borsayı doğrular ve hatalı güncellemede önceki fiyatı bırakır. Ağ testi bir üretim hesabıyla yapılmadı. BIST, VOO/QQQ/SMH, FX, kripto veya fon sınıflarında kullanılan otomatik senaryo testleri sağlayıcı cevabını taklit eder. Gerçek servis kapsamı ve kotası doğrulanmadan bu testler canlı destek kanıtı değildir.

Sembol/pazar örnekleri THYAO@XIST, QQQ, VOO, SMH, BTC/USD, ETH/USD, USD/TRY ve EUR/TRY. GRAM ve GRAMGUMUS teorik ons/kur dönüşümüdür, fiziki alış veya satış fiyatı değildir. USDT, USD yerine kullanılmaz. Yerel uygulamada bağımsız TEFAS kaynağı doğrulanmadı. Güvenilir tarihli TL fiyat CSV’si kullanılabilir. Önceden yüklenen dizilerde kaynak/para birimi alanı bulunmadığından TL olduğunu kullanıcının açıkça onaylaması gerekir.

## Kategoriler, mevduat ve manuel değer

`investment-categories.js` gelir, gider ve kullanıcı portföy kategorilerine sabit kimlik, renk, simge, arşiv durumu ve eski adlar verir. Türkçe adlar normalize edilir. Finans JSON alanı katalogla beraber eşitlenir. Arşiv değişikliği ayrı tarih taşır. Geçmiş işlemler, limitler, şablonlar ve düzenli işlemler eski adları koruyan eşleme üzerinden yeni adı alır. Defter ve V9 PDF aynı işlem kategorilerini kullanır. Eski sürüm istemcisinin V8 finans belgesini tümüyle yazması halen eski istemci davranışına bağlıdır. İki canlı cihazla test edilmedi.

`investment-assets.js` kategori, ekonomik tür ve fiyatlandırmayı ayırır. Manuel değer zaman çizgisi, değerleme tarihlerini ve önceki/yeni tutarı saklar. EUR portföy değerinde manuel olarak girilmiş kur açık bir varsayımdır. Portföy fiyat alanına birim veya toplam değer girilebilir. Yatırım çeşitliliği ekonomik türü kullanmaya devam eder.

Mevduat varsayılan olarak 365 günlük hesap kullanır, banka yöntemi seçilebilir. Brüt faiz ve stopaj ayrı ayrı kuruşa yuvarlanır. 1.000.000 TL, %40, 32 gün ve %15 stopaj ile brüt 35.068,49 TL, stopaj 5.260,27 TL, net 29.808,22 TL ve toplam 1.029.808,22 TL. Varsayımsal MEVDUAT senaryosu her yeni katkıya ayrı vade başlatır. Vade öncesi tahakkuk model değeridir. Tarihsel mevduat kaynağı bağlanmadı. Tek vadeli, ayrı ödenen TL faizinin kaydı için kullanıcı onayı ve dönem kimliğine dayalı tekrar kontrolü var.

## OCR ve yayın sınırları

Yön belirsizse ek yerel Tesseract okumaları, soluk termal baskı için filtre ve uzun fişler için daha yüksek çözünürlük eklendi. Mevcut perspektif, gölge, bulanıklık, indirim ve toplam doğrulaması korunuyor. Gerçek fiş doğruluk ölçümü için kişisel bilgileri temizlenmiş görüntüler gerekiyor. Sentetik testler gerçek fiş doğruluğunun yerine geçmez.

V8.7.5 PR’ı mevcut canlı şemaya uyumludur. V9 PR #4 için mevcut güvenli üretim yedeği ve önceden hazırlanan SQL geçişleri yayın kapısı olarak kalır. Bu çalışma ek SQL migration içermez. Üretime herhangi bir değişiklik uygulanmadı.

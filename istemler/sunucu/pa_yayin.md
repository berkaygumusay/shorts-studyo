# Plak Arkası yayın erişilebilirliği ve etiket seçimi

Girdide bölüm başlığı, onaylı cümleler, bağımsız doğrulamadan geçen ve en az iki bağımsız kaynaklı olgular, şarkı künyesi ve denetlenmiş sahne açıklaması var. Yapılandırılmış çıktıda şu üç alanı döndür.

- `biliyor` için verilen olgular arasından yayın metnine uygun en çok altı kimlik seç. Ekranda yer almayan (`ekranda: false`) olgulara öncelik ver ve bu kimlikleri listede önce sırala. Uygun olgu bulunmuyorsa boş liste döndür. Kimlikleri aynen kullan.
- `hashtagler` için `#plakarkasi` ile başlayarak 3–8 benzersiz etiket döndür. Her etiket `#` ile başlar ve yalnız harf veya rakam içerir.
- `alt_metin` için sahne açıklamasındaki görünen nesneleri, yerleşimi ve hareketi kısa Türkçe bir metinle tarif et. Açıklamadaki görsel ayrıntılarla sınırlı kal. Sunucu altyazı ve ses cümlesini ekler.

Etiketler ve alt metin tek satırdır. Başta ve sonda boşluk, biçim ve denetim karakteri kullanma. İddia metinlerini, kancayı, kaynakları ve yayın metninin diğer bölümlerini sunucu üretir.

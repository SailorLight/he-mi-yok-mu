# He mi Yok mu?

Romantik soru akisi uygulamasi. Panelden akis linki olusturulur, karsi taraf sorulara sirayla `He` der, `Yok` butonu imlecten kacar.

## Bilgisayarda calistirma

```bash
npm start
```

Sonra tarayicida ac:

```text
http://localhost:3000
```

## Gercek link yapmak

Bu proje Node.js server olarak calisir. Render, Railway veya benzeri bir Node hosting servisine yuklenebilir.

Hosting ayarlari:

```text
Build Command: bos birak
Start Command: npm start
```

Yayina alindiktan sonra linkler su sekilde olur:

```text
https://site-adin.onrender.com/istek/abc123
```

Not: Cevaplar `data/flows.json` dosyasinda saklanir. Kalici kayit icin hosting tarafinda persistent disk veya veritabani kullanmak daha iyidir.

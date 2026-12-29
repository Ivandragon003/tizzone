# Tizzone

Sito dimostrativo di una braceria inventata. I tagli sono modellati in Blender e si girano in 3D nel browser.

- **Scroll = camera**: griglia, brace, taglio in vetrina, sezione della carne.
- **Quattro tagli** da trascinare, ognuno con un video sulla brace reso in Cycles.
- **Cottura**: il colore dell'interno è calcolato dalla temperatura al cuore (44–74°), non sono foto.
- **Quanta ne serve**: dal numero di persone ai tagli da ordinare.
- Prenotazione di prova: non invia e non salva nulla.

## Provarlo

```
npm install
npm run dev      # http://localhost:8080
npm run build    # aggiorna js/
```

La cartella è già pronta da pubblicare: `js/` contiene il codice compilato.

## Contenuti

Prezzi, pesi, cotture e carta: `src/dati.js`. Testi: `index.html`. Scena 3D: `src/scena.js`.

## Rifare i modelli (Blender 4.5)

```
python blender/maschere.py blender/maschere
blender -b -P blender/tagli.py -- glb   --taglio picanha --out modelli-grezzi
blender -b -P blender/tagli.py -- foto  --taglio picanha --res 1280x720 --spp 64 --out picanha.png
blender -b -P blender/tagli.py -- video --taglio picanha --res 960x540 --spp 8 --fotogrammi 32 --a 32 --out fotogrammi
npx gltf-transform optimize modelli-grezzi/picanha.glb modelli/picanha.glb --compress meshopt --texture-compress webp --simplify false --join false --flatten false --instance false --palette false
```

three.js è MIT. Font Anybody e Schibsted Grotesk, licenza OFL (in `fonts/`).

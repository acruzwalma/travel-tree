# Travel Tree

Point your phone at a Christmas ornament and it opens the photo album from that trip.

- `index.html`, `style.css`, `app.js`: screens and flow. `tree.js`: the home page tree, where each ornament keeps its own branch. `lights.js`: the blurred lights behind it. `room.js`: favorite photos drifting into focus behind the tree. `art/fir.webp`: the fir, made by `tools/grow.py`. `show.js`: the string of lights, garland and handoff to the album.
- `outline.js`, `outline-worker.js`: tracing the ornament's shape.
- `vision.js`: recognition, done on the phone. `store.js`: saving.
- `model/features.onnx`: MobileNetV2 (ONNX Model Zoo, Apache 2.0) with its classifier removed. `model/outline.onnx`: U²-Netp (Apache 2.0). `vendor/`: ONNX Runtime Web (MIT), qrcode-generator (MIT). `fonts/`: Gloock and Figtree (SIL OFL).
- A trip can have a highlight reel. It plays right after the scan, inside a frame of lights. Reels are stored as encrypted `data/r-*.bin` pieces. `sw.js` lets one start playing after its first piece arrives; if that fails, `app.js` waits for all of it.
- Trips saved without an ornament hang as luggage tags (`tagged` in `app.js`) and cannot be scanned until one is added.
- `data/`: trip names, ornament pictures, album links and favorite photos, all encrypted. The key is only in the guest link. If every copy of that link is lost, the ornaments have to be added again.

Design idea: focus. Home is the tree. An ornament comes forward when tapped, its colors light the room, and it always flies back to the same branch. One string of lights marks the middle, hugs the ornament's real shape, then unwinds into a garland of favorites that settles into the album.

When changing any `.js` or `.css` file, raise the `?v=` number everywhere in `index.html` and `outline.js`, or phones may run a mix of old and new files.

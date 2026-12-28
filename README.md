# The Travel Tree

Point your phone at a Christmas ornament and it opens the photo album from that trip.

- `index.html`, `style.css`, `app.js`: screens and flow. `lights.js`: the blurred tree lights.
- `vision.js`: recognition, done on the phone. `store.js`: saving.
- `model/features.onnx`: MobileNetV2 (ONNX Model Zoo, Apache 2.0) with its classifier removed. `vendor/`: ONNX Runtime Web (MIT), qrcode-generator (MIT). `fonts/`: Gloock and Figtree (SIL OFL).
- `data/ornaments.json`: trip names, thumbnails and album links, encrypted. The key is only in the guest link. If every copy of that link is lost, the ornaments have to be added again.

Design idea: focus. Lights stay blurred until you look at an ornament, then its colors light the room. In the scanner the glass is frosted and clears when a trip is recognized.

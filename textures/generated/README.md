# Generated game surfaces

## Object materials

Seven new PNGs were generated with the built-in image_gen tool and resized to 512 × 512 for the game. Bark, needles, and leaves are used in the forest and greenhouse. Alloy, polymer, chitin, and fabric are used on equipment, enemy models, pickups, and first-person sleeves. The wooden supply crate also uses the existing wood texture.

Shared prompt:

Use case: photorealistic-natural. Generate a single square seamless repeating game base-color texture of [material]. Flat orthographic material scan, even diffuse lighting, fills entire square edge to edge. Moderate contrast suited to a stylized 3D game. No directional lighting, no large objects, no vignette, no text, no watermark.

- `bark.png` — neutral medium warm brown fir bark, narrow vertical broken ridges and fine fissures, natural readable texture
- `foliage.png` — dense overlapping dark and mid green fir needles in small irregular clusters, fully opaque edge to edge, no visible sky or gaps, stylized natural ground-facing needle canopy
- `alloy.png` — light neutral grey satin coated metal, very fine machining grain, restrained scratches and subtly mottled abrasion, no panel lines or fasteners
- `polymer.png` — pale neutral grey pebble-grain molded polymer with even fine stippling and mild wear, no panel lines, no icons
- `chitin.png` — pale neutral grey alien chitin with delicate interlocking fine ridges and small flattened scales, understated organic detail, no glowing veins and no blood
- `leaves.png` — muted medium green overlapping broad leaves and delicate leaf veins, fully opaque edge to edge, no gaps
- `fabric.png` — pale neutral grey tightly woven dense ripstop fabric with subtle small square weave and fine fibers, flat uncreased fabric, no stitching or labels

## All-map coverage

All 22 entries in MAPS have a floor, wall and construction palette in surface-textures.js. Scenery is processed after underground rooms and slopes are created. Transparent glass, emissive lights and authored display graphics are preserved. Embedded textures support opening index.html through file://.

New images generated with the built-in image_gen tool:

- snow.png — Create a single square seamless tileable game base-color texture: bright cold white compacted snow with fine icy grain and subtle pale blue variations, no footprints, no objects, no rocks. Flat orthographic material scan, even diffuse lighting, readable fine detail, moderate bright midtones, no baked shadows, no perspective, no vignette, no border, no watermark. Intended for stylized 3D action game surfaces.
- wood.png — Create a single square seamless tileable game base-color texture: warm medium tan weathered timber planks with visible fine wood grain and modest seams, small wear, no nails protruding, no objects. Flat orthographic material scan, even diffuse lighting, readable fine detail, moderate bright midtones, no baked shadows, no perspective, no vignette, no border, no watermark. Intended for stylized 3D action game surfaces.
- carpet.png — Create a single square seamless tileable game base-color texture: muted warm beige yellow office carpet, dense short woven fibers, subtle worn patches, no objects, no patterns or text. Flat orthographic material scan, even diffuse lighting, readable fine detail, moderate bright midtones, no baked shadows, no perspective, no vignette, no border, no watermark. Intended for stylized 3D action game surfaces.


## Bright grass update

Active forest ground: grass.png (replaces earth.png in the game).
Generated with the built-in image_gen tool. Exact prompt:

Generate a single square seamless tileable game base-color texture of lush bright green short forest grass. Dense fine blades covering the entire surface, fresh yellow-green and medium green variations, readable fine detail, very little visible soil, no stones, no flowers, no objects. Flat orthographic overhead material scan, even diffuse lighting, bright midtones, no dark patches, no baked shadows, no perspective, no vignette, no borders, text or watermark. Edges should tile seamlessly. Natural but suited to a stylized 3D action game.

Generated surface materials now retain 30% of their original colour tint and use a 1.5 linear base-colour brightness multiplier in the shader. Original PNGs are preserved.

Generated with the built-in image_gen tool. Each PNG is a separate base-color surface.

Shared prompt:
Use case: photorealistic-natural. Generate a single square 1024x1024 tileable game base-color texture: [surface]. Orthographic flat surface fills entire image edge to edge, seamless repeating edges on all sides, even diffuse lighting, no baked directional shadows, no perspective, no vignette, no border, no text, no watermark. Restrained detail suited to a stylized 3D action game.

- asphalt.png: neutral gray asphalt, fine grain aggregate, a few subtle hairline cracks, one faded white broken lane marking running vertically through center, marking continues naturally across tile
- concrete.png: light neutral gray concrete plaster wall, subtle stains and faint construction seams, no objects
- metal.png: neutral light gray steel industrial panels with subtle seams and small scratches, modest wear, no extreme rust, no controls or labels
- earth.png: forest earth with small stones, dry brown soil and sparse moss, no large leaves or plants
- canyon.png: warm pale sandstone rock, fine sedimentary layers and weathered mineral grain
- ruins.png: neutral gray ancient weathered stone masonry, irregular stone blocks with shallow seams and scattered dust


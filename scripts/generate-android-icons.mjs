import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

// Use the exact image supplied by the user as the AeRifvX launcher artwork.
const source = path.resolve('assets/aerifvx-approved-icon.webp')
const root = path.resolve('android/app/src/main/res')
const densities = { mdpi:48, hdpi:72, xhdpi:96, xxhdpi:144, xxxhdpi:192 }
if (!fs.existsSync(source)) throw new Error('Approved AeRifvX app icon image is missing')
for (const [density,size] of Object.entries(densities)) {
  const dir = path.join(root, `mipmap-${density}`)
  fs.mkdirSync(dir,{recursive:true})
  const png = await sharp(source).resize(size,size,{fit:'fill'}).png().toBuffer()
  await fs.promises.writeFile(path.join(dir,'ic_launcher.png'),png)
  await fs.promises.writeFile(path.join(dir,'ic_launcher_round.png'),png)
}
console.log('Generated AeRifvX launcher icons from the exact user-approved image for all Android densities.')

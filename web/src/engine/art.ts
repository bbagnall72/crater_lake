import { LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader } from 'three';

/**
 * Loads the pictures of an area. Await it at the top of a file, so that they are there before the area is built. Pictures
 * stay in memory for the next visit; the headset's copy is freed with the area. u goes right and v goes down.
 */
export async function loadPictures<Name extends string>(files: Record<Name, string>, data: NoInfer<Name>[] = []): Promise<Record<Name, Texture>> {
  // Geometry workers share the atlas coordinates with the renderer, without decoding the pictures.
  if (typeof document === 'undefined') {
    return Object.fromEntries(Object.keys(files).map((name) => [name, new Texture()])) as Record<Name, Texture>;
  }
  const loader = new TextureLoader();
  const load = async (name: Name) => {
    // Without its picture an area is ugly, but it can still be played.
    const picture = await loader.loadAsync(files[name]).catch(() => { console.warn(`No picture ${name}`); return grey(); });
    picture.wrapS = picture.wrapT = RepeatWrapping;
    picture.flipY = false;
    picture.minFilter = LinearMipmapLinearFilter;
    picture.anisotropy = 4;
    picture.colorSpace = data.includes(name) ? NoColorSpace : SRGBColorSpace;
    return [name, picture] as const;
  };
  return Object.fromEntries(await Promise.all((Object.keys(files) as Name[]).map(load))) as Record<Name, Texture>;
}

function grey() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 4;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 4, 4);
  const texture = new Texture(canvas);
  texture.needsUpdate = true;
  return texture;
}

// Pass the host's PlayCanvas namespace and tracked camera entity.
// The host owns XR session start/end and the choice of comfortable quad size.
export function attachOsdQuad(pc, app, head, surface, {
  distance = 1.5, width = 1.8, height = 1.125, layer = pc.LAYERID_UI
} = {}) {
  // Closing a draft can restore a different font or grid size.
  surface.setImmersive(true);
  const { canvas } = surface;
  const texture = new pc.Texture(app.graphicsDevice, {
    name: 'OSD', width: canvas.width, height: canvas.height,
    mipmaps: false, minFilter: pc.FILTER_NEAREST, magFilter: pc.FILTER_NEAREST,
    addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE
  });
  texture.setSource(canvas);
  let revision = surface.revision;
  const material = new pc.StandardMaterial();
  material.useLighting = false;
  material.useFog = false;
  material.emissive.set(1, 1, 1);
  material.emissiveMap = texture;
  material.opacityMap = texture;
  material.opacityMapChannel = 'a';
  material.blendType = pc.BLEND_NORMAL;
  material.depthTest = material.depthWrite = false;
  material.update();

  const quad = new pc.Entity('OSD', app);
  quad.addComponent('render', {
    type: 'plane', material, layers: [layer], castShadows: false, receiveShadows: false
  });
  quad.setLocalPosition(0, 0, -distance);
  quad.setLocalEulerAngles(90, 0, 0);
  quad.setLocalScale(width, 1, height);
  head.addChild(quad);

  function sync() {
    if (revision === surface.revision) return;
    texture.upload();
    revision = surface.revision;
  }
  app.on('prerender', sync);
  let closed = false;
  return {
    quad, texture,
    dispose() {
      if (closed) return;
      closed = true;
      app.off('prerender', sync);
      quad.destroy();
      material.destroy();
      texture.destroy();
      surface.setImmersive(false);
    }
  };
}

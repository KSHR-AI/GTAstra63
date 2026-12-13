import {MeshStandardMaterial} from 'three'
import {cafeKit} from './cafe-kit.js'
import {exteriorPatina} from './exterior-patina.js'
import {hillCurbs} from './hill-curbs.js'
import {hillRoofs} from './hill-roofs.js'
import {hillLeaves} from './hill-leaves.js'
import {staticView} from './visibility.js'

// The two batches already use world-space vertices. Project along the
// dominant face to keep the grain scale independent of the individual part.
function finish(scene){
  const material=new MeshStandardMaterial({vertexColors:true})
  const map=exteriorPatina(scene)
  material.onBeforeCompile=shader=>{
    shader.uniforms.hillGrain={value:map}
    shader.uniforms.hillWet=scene.userData.weather?.wet??{value:0}
    const vary='varying vec4 layer; varying vec2 grainUV;\n'
    shader.vertexShader=vary+'attribute vec4 finish;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 axis=abs(normal);
      layer=finish;
      grainUV=axis.y>=max(axis.x,axis.z) ? position.xz : axis.x>=axis.z ? position.zy : position.xy;
    `)
    shader.fragmentShader=vary+'uniform sampler2D hillGrain; uniform float hillWet;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float painted=int(layer.z*255.+.5)==2?1.:0.;
        vec4 wear=texture2D(hillGrain,grainUV*mix(vec2(1.46),vec2(.42,2.58),painted))-.5;
        float wet=saturate(hillWet*(.86+wear.a));
        float grain=mix(wear.r,wear.g,painted);
        diffuseColor.rgb*=max(.3,1.-.155*wet+.54*grain+.63*wear.a);
      `)
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=layer.g*(.74+.34*grain);')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(layer.r*(1.-.55*wet)+.23*grain,.13,.96);')
  }
  return material
}

export function hillDetails(scene,openBay=false){
  const solid=finish(scene)
  function batch(name,build){
    const kit=cafeKit({solid})
    build(kit)
    const mesh=kit.finish().children[0]
    mesh.name=name
    mesh.geometry.computeBoundingBox()
    scene.add(mesh)
    return mesh
  }
  const batches=[
    {mesh:batch('Hyde • eaves and chimneys',kit=>hillRoofs(kit,openBay)),maxRange:96,airRange:66},
    {mesh:batch('Hyde • enamel and cast iron',hillCurbs),maxRange:44,airRange:30}
  ]
  const view=staticView(scene),previous=scene.onBeforeRender
  scene.onBeforeRender=function(renderer,scene,camera,...rest){
    previous.call(this,renderer,scene,camera,...rest)
    const air=scene.userData.graphics?.name==='air'
    for(const {mesh,maxRange,airRange} of batches){
      const box=mesh.geometry.boundingBox
      const range=air ? airRange : maxRange
      mesh.castShadow=!air
      mesh.visible=box.distanceToPoint(camera.position)<range &&
        (view.intersectsBox(box) || !!(mesh.castShadow && view.shadow?.intersectsBox(box)))
    }
  }
  return hillLeaves(scene)
}

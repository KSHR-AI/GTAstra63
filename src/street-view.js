import { MathUtils, Vector3 } from 'three'
import { eyeCamera } from './eye-camera.js'

// Keep the full character in the sun shadow. At eye level the face and
// collar sit across the lens. Only the observer sees the jacket tucked
// back, while the arms, trousers and shoes are the actual animated rig.
const shadowLayer=19
function bodyView(scene,player){
  const light=scene.children.find(child=>child.isDirectionalLight && child.castShadow)
  const layers=light.shadow.camera.layers
  const part=joint=>player.getObjectByName(joint).children.find(child=>child.isMesh)
  const hips=player.getObjectByName('hips')
  const lengths=[-1,1].map(side=>-player.getObjectByName('fore'+side).position.y)
  const originals=['head','chest','arm-1','arm1'].map(part)
  const masks=originals.map(mesh=>mesh.layers.mask)
  const shadowMask=layers.mask
  const offset=new Vector3()
  let lining,showing=false
  function copy(index,joint){
    const mesh=originals[index].clone(false)
    mesh.name=index===1?'Jacket from above':'Sleeve from above'
    mesh.layers.mask=masks[index]
    mesh.castShadow=false
    mesh.matrixAutoUpdate=false
    joint.add(mesh)
    return mesh
  }
  function jacket(){
    const coat=copy(1,hips)
    // Use the hip joint to keep the hem against the waistband. The upper
    // fabric recedes behind the eyes even when the runner leans forward.
    coat.matrix.set(.94,0,0,0, 0,.88,0,0, 0,.18,.95,0, 0,0,0,1)
    return [coat,copy(2,originals[2].parent),copy(3,originals[3].parent)]
  }
  function sleeve(mesh,side){
    // Keep the elbow seam fixed to the animated forearm and move the
    // shoulder seam back with the jacket during a sprint or a jump.
    hips.localToWorld(offset.set(.221*side,.475,.059))
    mesh.parent.worldToLocal(offset)
    const {x,y,z}=offset, length=lengths[side>0?1:0]
    mesh.matrix.set(1,x/length,0,x, 0,1+y/length,0,y, 0,z/length,1,z, 0,0,0,1)
    mesh.matrixWorldNeedsUpdate=true
  }
  return active=>{
    if(active!==showing){
      showing=active
      if(active){
        for(const mesh of originals)mesh.layers.set(shadowLayer)
        layers.enable(shadowLayer)
        lining??=jacket()
      }else{
        originals.forEach((mesh,i)=>mesh.layers.mask=masks[i])
        layers.mask=shadowMask
      }
      for(const mesh of lining)mesh.visible=active
    }
    if(active){
      sleeve(lining[1],-1)
      sleeve(lining[2],1)
    }
  }
}

export const lookPitch=(value,first)=>first ? MathUtils.clamp(value,-1.25,1.38) : MathUtils.clamp(value,-.65,.85)

// Express the accepted world displacement in the viewer's frame. A blocked
// input can't generate a step, even when sliding parallel to a building.
export function orientWalker(player,yaw,dx,dz,dt){
  const s=Math.sin(yaw),c=Math.cos(yaw)
  player.rotation.y=-yaw
  const travel=player.userData.travel??={}
  travel.forward=(dx*s-dz*c)/dt
  travel.right=(dx*c+dz*s)/dt
}

export function streetView(scene,camera,player){
  const eyes=eyeCamera(camera,player)
  const body=bodyView(scene,player)
  let active=false
  return {
    body,
    get active(){return active},
    follow(options){
      if(!active)eyes.reset()
      active=true
      eyes.follow(options)
    },
    leave(){
      active=false
      body(false)
    }
  }
}

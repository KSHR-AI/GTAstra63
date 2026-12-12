import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {atmosphere} from '../src/sky.js'
import {rotatedCloudGrid} from '../src/clouds.js'

test('rotated noise preserves interior samples and repeats on both coast axes',()=>{
  const n=20
  const grid=Float32Array.from({length:n*n},(_,i)=>i)
  const samples=rotatedCloudGrid(grid,n)
  const sample=(i,j)=>samples[j*2*n+n+i]
  for(let j=0;j<2*n;j++)for(let i=-n;i<n;i++){
    const x=(3*i+4*j)/(5*n),y=(3*j-4*i)/(5*n)
    if(x>=0 && x<1 && y>=0 && y<1){
      assert.equal(sample(i,j),grid[(j%n)*n+(i+n)%n])
    }
    if(i+12<n && j+16<2*n)assert.equal(sample(i,j),sample(i+12,j+16))
    if(i-16>=-n && j+12<2*n)assert.equal(sample(i,j),sample(i-16,j+12))
  }
})

test('the shared density map has no sharp line at either wrap boundary',()=>{
  const scene=new Scene()
  atmosphere(scene)
  const {data,width:n}=scene.userData.cloudField.image
  for(const [step,row] of [[1,n],[n,1]]){
    let seam=0,inside=0
    for(let j=0;j<n;j++){
      const start=j*row
      seam+=Math.abs(data[start]-data[start+(n-1)*step])
      for(let i=1;i<n;i++){
        const k=start+i*step
        inside+=Math.abs(data[k]-data[k-step])
      }
    }
    // Keep the texture's fine detail at the seam even when magnified.
    const ratio=seam*(n-1)/inside
    assert.ok(ratio>.5 && ratio<1.5)
  }
})

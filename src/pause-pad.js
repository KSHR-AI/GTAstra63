// Use the actual layout, including wrapping, conditional controls and closed details.
export function neighbor(items,active,dx,dy){
  const rows=[]
  for(const node of items){
    if(node.disabled||node.matches('details:not([open]) :not(summary)'))continue
    const {left,top,width,height}=node.getBoundingClientRect()
    if(!width||!height)continue
    const x=left+width/2,y=top+height/2
    let row=rows.at(-1)
    if(!row||Math.abs(row[0].y-y)>height/2)rows.push(row=[])
    row.push({node,x,y})
  }
  const i=rows.findIndex(row=>row.some(item=>item.node===active))
  if(i<0)return rows[0]?.[0].node
  const row=rows[i],j=row.findIndex(item=>item.node===active)
  if(dx)return row[(j+dx+row.length)%row.length].node
  const distance=item=>Math.abs(item.x-row[j].x)
  return rows[(i+dy+rows.length)%rows.length].reduce((a,b)=>distance(a)<=distance(b)?a:b).node
}

// Button edges come from the same poll as gameplay. Discard the first sample
// after connection or focus loss, even when the browser reports a fresh edge.
export function pausePad(dialog,menu){
  let ready=false,resuming=false,device
  function reset(){
    ready=false
    dialog.classList.remove('padFocus')
    if(menu.confirming)dialog.querySelector('#keepSave').focus()
  }
  function transition(open){
    reset()
    resuming=!open
  }
  function focus(node){
    node.focus({preventScroll:true})
    node.scrollIntoView({block:'center',inline:'nearest'})
  }
  function navigate(pad){
    const current=document.activeElement
    const dx=Number(pad.right)-Number(pad.left),dy=Number(pad.down)-Number(pad.up)
    if(pad.cancel||pad.pause){
      if(menu.assigning)menu.bind('Escape')
      else menu.toggle()
      return
    }
    if(menu.assigning||(!dx&&!dy&&!pad.jump))return
    if(pad.up&&pad.down||pad.left&&pad.right)return
    dialog.classList.add('padFocus')
    if(dy||dx){
      if(!dy&&current.type==='range'){
        current.stepUp(dx)
        for(const type of ['input','change'])current.dispatchEvent(new Event(type,{bubbles:true}))
        focus(current)
      }else{
        const items=dialog.querySelectorAll('button,input,summary,a[href]')
        const next=neighbor(items,current,dy?0:dx,dy)
        if(next)focus(next)
      }
    }else if(dialog.contains(current)&&current!==dialog&&current.type!=='range'){
      current.click()
      if(dialog.open&&!dialog.inert){
        const target=document.activeElement
        focus(dialog.contains(target)&&target!==dialog?target:dialog.querySelector('#resume'))
      }
    }
  }
  function read(pad,photo=false){
    if(menu.confirming&&device!==pad?.mapDevice)reset()
    device=pad?.mapDevice
    if(!pad){
      if(ready)reset()
      return null
    }
    if(!ready){
      ready=pad.menuReleased
      if(dialog.open||photo)return null
      if(pad.pause)pad={...pad,pause:false}
    }
    if(photo)return pad
    if(dialog.open){
      if(!menu.locked)navigate(pad)
      return null
    }
    if(pad.pause&&!menu.locked){
      menu.toggle()
      if(dialog.open)dialog.classList.add('padFocus')
      return null
    }
    // A held brake, stick or trigger must return to rest before driving.
    if(resuming&&!pad.neutral)return null
    resuming=false
    return pad
  }
  return {read,reset,transition}
}

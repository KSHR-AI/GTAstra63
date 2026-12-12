function portableSong(data){
  const encoded=data.slice(data.indexOf(',')+1)
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded).buffer
  const binary=atob(encoded)
  const bytes=new Uint8Array(binary.length)
  for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i)
  return bytes.buffer
}

async function fetchSong(url,signal){
  const response=await fetch(url,{signal})
  if(!response.ok)throw Error('Audio file unavailable')
  return response.arrayBuffer()
}

// The portable game embeds recordings. The web build uses cacheable URLs.
export function audioBytes(url,signal){
  return url.startsWith('data:')?portableSong(url):fetchSong(url,signal)
}

export async function readNativeWorkers(rows,work){
 const result=new Array(rows.length);let cursor=0,failed=false,failure
 // Stop assigning rows after the first failure, but keep every started worker
 // alive through its body parsing and followup reads before returning the error.
 await Promise.all(Array.from({length:Math.min(4,rows.length)},async()=>{
  while(cursor<rows.length&&!failed){
   const index=cursor++
   try{result[index]=await work(rows[index],index)}catch(error){if(!failed){failed=true;failure=error}}
  }
 }))
 if(failed)throw failure
 return result
}

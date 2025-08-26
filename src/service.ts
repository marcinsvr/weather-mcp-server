export const handleGetWeather = async ({ city }: { city: string }) => {  
  return { 
    content: [
        { 
            type: 'text', 
            text: `Weather is lovely Today in ${city}. Sun is shining, birds are singing, couple clouds are floating by!` 
        }
    ] } as any;  
}

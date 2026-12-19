const { spawn } = require("child_process");

(async()=>{
  const chrome= spawn(`"C:/Program Files/Google/Chrome/Application/chrome.exe"`,
  [
    "--remnote-debugging-port=9222",
  /*{shell:true}*/
    "--remote-allow-origins)*"
    ],
    {
      detached : true,
      stdio : "ignore"
    }
  )<
  chrome.unref();
})()
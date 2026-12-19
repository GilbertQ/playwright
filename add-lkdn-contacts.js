const { chromium } = require("@playwright/test")
const { spawn } = require("child_process");
const fs = require("fs");

(async()=>{
const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
let browser = null;
let chrome = null;
try{
if (!fs.existsSync(chromePath)) {
 // console.error("No encuentro Chrome en:", chromePath);
  process.exit(1);
}

//const 
chrome = spawn(chromePath, [
  "--remote-debugging-port=9222",
  "--remote-allow-origins=*",
  "--user-data-dir=C:\\chrome-debug-profile"
], {
  detached: true,
  stdio: "ignore"
});

chrome.on("error", (err) => {
//  console.error("Error iniciando Chrome:", err);
});

chrome.unref();

//console.log("Chrome iniciado con debugging en puerto 9222");

await new Promise(r=> setTimeout(r,3_000));

//const 
browser = await chromium.connectOverCDP("http://localhost:9222");
const defaultContext = browser.contexts()[0];
const page = defaultContext.pages()[0];

await page.goto("https://www.linkedin.com/mynetwork");

await page.waitForLoadState('domcontentloaded');


await page.waitForTimeout(1500);

async function buscarSuggestions() {

    const main = page.locator('main');

    for (let i = 0; i < 15; i++) {

        const encontrado = await page.getByText(
            'Suggestions for you',
            { exact: true }
        ).count();

        if (encontrado > 0) {
         //   console.log('Se encontró Suggestions for you');
            return true;
        }

        await main.evaluate(el => {
            el.scrollTop += 400;
        });

        await page.waitForTimeout(1000);

        const posicion = await main.evaluate(el => ({
            scrollTop: el.scrollTop,
            scrollHeight: el.scrollHeight,
            clientHeight: el.clientHeight
        }));

        // console.log('Posición:', posicion);
    }

   /* console.log('No se encontró Suggestions for you');*/
    return false;
}

await buscarSuggestions();

const lista = page.locator(
    "//h2[contains(normalize-space(.), 'Suggestions for you')]/following::div[@role='list'][1]"
);
async function cargarTodosLosPerfiles() {

    const main = page.locator('main');

    const lista = page.locator(
        "//h2[contains(normalize-space(.), 'Suggestions for you')]/following::div[@role='list'][1]"
    );

    let anterior = 0;
    let intentosSinCambios = 0;

    while (intentosSinCambios < 4) {

        const actual = await lista.locator('[role="listitem"]').count();

      /*  console.log(`Perfiles cargados: ${actual}`);*/

        if (actual > anterior) {
            anterior = actual;
            intentosSinCambios = 0;
        } else {
            intentosSinCambios++;
        }

        await main.evaluate(el => {
            el.scrollTop += 500;
        });

        await page.waitForTimeout(1200);
    }
/*
    console.log(
        'Total de perfiles:',
        await lista.locator('[role="listitem"]').count()
    );
    */
}

await cargarTodosLosPerfiles();

const listad = page.locator(
    "//h2[contains(normalize-space(.), 'Suggestions for you')]/following::div[@role='list'][1]"
);

const personas = listad.locator('[role="listitem"]');

const total = await personas.count();

for (let i = 0; i < total; i++) {

    const persona = personas.nth(i);

    const spans = persona.locator('a[href*="linkedin.com/in/"] p span');

    const nombre = await spans.nth(0).textContent().catch(() => null);

    const posicion = await spans.nth(1).textContent().catch(() => null);
}

const matches = ["qa","automation","pruebas","testing","playwright","sqa"];

const contactsThatMatch = [];
for (let i = 0; i < total; i++) {
  const persona = personas.nth(i);
  const spansd = persona.locator('a[href*="linkedin.com/in/"] p span');
  let currentRole = (await spansd.nth(1).textContent().catch(() => null)) ?? "";
  const cargo = currentRole.toLowerCase();
  for(const match of matches){
  if (cargo.includes(match.toLowerCase())) {
            contactsThatMatch.push(persona);
            console.log("Coincidencia:", currentRole);
            break;
        }
  }  
}

//console.log(contactsThatMatch.length)

const ahora = new Date();
const pad = n => String(n).padStart(2, "0");
const nombreArchivo = `${ahora.getFullYear()}${pad(ahora.getMonth() + 1)}${pad(ahora.getDate())}${pad(ahora.getHours())}${pad(ahora.getMinutes())}.csv`;
 
const filas = [["nombre", "cargo", "invitacion_enviada"]];

for (let contact of contactsThatMatch){
  const spanse = contact.locator('a[href*="linkedin.com/in/"] p span');
  const currentR = (await spanse.nth(1).textContent().catch(() => null)) ?? "";
  const nombre = (await spanse.first().textContent().catch(() => null)) ?? "";
  const botonConnect = contact.locator('button[aria-label*="Invite"]');
  let enviada = "no";
  if (await botonConnect.count() > 0) {
    await botonConnect.click();
    enviada = "si";
    await page.waitForTimeout(5_000);
  }
  filas.push([nombre.trim(), currentR.trim(), enviada]);
}

const escapar = v => `"${String(v).replace(/"/g, '""')}"`;
const csv = filas.map(f => f.map(escapar).join(",")).join("\n");
if(contactsThatMatch.length>0){
    fs.writeFileSync(nombreArchivo, "\uFEFF" + csv, "utf8");
    console.log("Archivo guardado:", nombreArchivo);
    } else {
        console.log("No contacts to add");
    }
} catch (error) {

        console.error('Error:', error);

    } 

    finally {

    console.log("Cerrando navegador...");

    try {
        if (browser && browser.isConnected()) {
            await browser.close();
            console.log("Conexión de Playwright cerrada.");
        }
    } catch (error) {
        console.log("Error cerrando Playwright:", error.message);
    }

    try {
        if (chrome && !chrome.killed) {
            chrome.kill();
            console.log("Señal de cierre enviada a Chrome.");
        }
    } catch (error) {
        console.log("Error cerrando Chrome:", error.message);
    }

}

})
()
const express = require('express');
const cors = require('cors');
const { GoogleGenAI } = require('@google/genai');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const client = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY });

const TWILIO_SID = process.env.TWILIO_SID;
const TWILIO_TOKEN = process.env.TWILIO_TOKEN;
const TWILIO_FROM = process.env.TWILIO_FROM;

const PROPERTY_IMAGES = {
  'fresno': 'https://img.youtube.com/vi/hXvDQ82NxFg/maxresdefault.jpg',
  'olivo': 'https://img.youtube.com/vi/gsXGJUdcIck/maxresdefault.jpg',
  'acacia': 'https://img.youtube.com/vi/49rVtCtBnHg/maxresdefault.jpg',
  'eucalipto': 'https://img.youtube.com/vi/CmHYkstdPGa/maxresdefault.jpg',
  'encino blanco': 'https://img.youtube.com/vi/gy50mYOCKHk/maxresdefault.jpg',
  'encino verde': 'https://img.youtube.com/vi/Wh3Abn2BzmU/maxresdefault.jpg',
  'encino dorado': 'https://img.youtube.com/vi/vxrIWPZpR7g/maxresdefault.jpg',
  'chipre': 'https://img.youtube.com/vi/WqHQMl-1jIs/maxresdefault.jpg',
  'lavanda': 'https://img.youtube.com/vi/ljkPBSWxb0I/maxresdefault.jpg',
  'dalia': 'https://img.youtube.com/vi/gXWVb_kzkgM/maxresdefault.jpg',
  'gardenia': 'https://img.youtube.com/vi/tNnivu55k0s/maxresdefault.jpg',
  'andes': 'https://img.youtube.com/vi/ljkPBSWxb0I/maxresdefault.jpg',
  'andes residencial': 'https://img.youtube.com/vi/ljkPBSWxb0I/maxresdefault.jpg'
};

const FEMALE_NAMES = ['sandy', 'maria', 'maría', 'ana', 'laura', 'carmen', 'patricia', 'rosa', 'lucia', 'lucía', 'sofia', 'sofía', 'andrea', 'gabriela', 'fernanda', 'daniela', 'alejandra', 'mariana', 'valentina', 'camila', 'natalia', 'paula', 'diana', 'monica', 'mónica', 'lola', 'paty', 'karla', 'karen', 'clara', 'caro', 'carolina'];

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function isFemale(name) {
  return FEMALE_NAMES.includes(name.toLowerCase());
}

async function downloadImageAsBase64(url) {
  const response = await fetch(url);
  const buffer = await response.arrayBuffer();
  return Buffer.from(buffer).toString('base64');
}

async function sendWhatsApp(to, message, mediaUrl) {
  const url = 'https://api.twilio.com/2010-04-01/Accounts/' + TWILIO_SID + '/Messages.json';
  const auth = Buffer.from(TWILIO_SID + ':' + TWILIO_TOKEN).toString('base64');
  
  const params = new URLSearchParams({ From: 'whatsapp:' + TWILIO_FROM, To: to, Body: message });
  if (mediaUrl) params.append('MediaUrl', mediaUrl);

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Authorization': 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });
  console.log('Enviado:', (await res.json()).sid);
}

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.post('/generate-and-send', async (req, res) => {
  const { clientName, propertyName, phone } = req.body;
  console.log('🎬 Video para:', clientName, '-', propertyName);

  res.json({ success: true, message: 'Generando...' });

  try {
    const bienvenida = isFemale(clientName) ? 'Bienvenida' : 'Bienvenido';
    console.log('👤', bienvenida, clientName);

    const propKey = propertyName.toLowerCase();
    const imageUrl = PROPERTY_IMAGES[propKey];
    
    const prompt = bienvenida + ' ' + clientName + ', te presento ' + propertyName + ' de Grupo Santa Rita. Este puede ser tu nuevo hogar. Agenda una cita con nosotros. Movimiento de camara cinematografico suave. Voz femenina narrando en español mexicano.';

    let result;
    
    if (imageUrl) {
      console.log('🖼️ Descargando imagen de:', imageUrl);
      const base64 = await downloadImageAsBase64(imageUrl);
      console.log('🖼️ Imagen lista, generando video con foto real...');
      
      result = await client.models.generateVideos({
        model: 'veo-3.1-generate-preview',
        prompt: prompt,
        image: {
          imageBytes: base64,
          mimeType: 'image/jpeg'
        },
        config: { duration: 8, aspectRatio: '16:9' }
      });
    } else {
      console.log('🎨 Sin imagen, generando solo con IA...');
      result = await client.models.generateVideos({
        model: 'veo-3.1-generate-preview',
        prompt: prompt,
        config: { duration: 8, aspectRatio: '16:9' }
      });
    }

    console.log('✅ Operación:', result.name);

    for (let i = 0; i < 18; i++) {
      await sleep(10000);
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/' + result.name + '?key=' + process.env.GOOGLE_API_KEY);
      const op = await response.json();
      
      if (op.done) {
        const fileId = op.response.generateVideoResponse.generatedSamples[0].video.uri.split('/')[5].split(':')[0];
        const videoUrl = 'https://generativelanguage.googleapis.com/v1beta/files/' + fileId + ':download?alt=media&key=' + process.env.GOOGLE_API_KEY;
        
        console.log('✅ Video listo!');
        await sendWhatsApp(phone, '🎥 ' + clientName + ', aqui esta tu video de ' + propertyName + '!', videoUrl);
        console.log('✅ Enviado');
        return;
      }
      console.log('🔍 Verificando... (' + (i+1) + '/18)');
    }

    await sendWhatsApp(phone, 'El video tardo mucho. Intenta de nuevo.');
  } catch (error) {
    console.error('Error:', error.message);
    await sendWhatsApp(phone, 'Error generando video.');
  }
});

app.listen(PORT, function() { console.log('🚀 Server en puerto ' + PORT); });

require("dotenv").config();
const {
  GoogleGenerativeAI,
  HarmBlockThreshold,
  HarmCategory,
} = require("@google/generative-ai");
const { Client, GatewayIntentBits } = require("discord.js");
const express = require('express');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

const CHANNELS = process.env.CH_ID;

const chatHistories = new Map();
const MAX_HISTORY = 10; // Set maximum number of messages to keep in history

// Clear chat histories on bot startup
client.on("ready", () => {
    chatHistories.clear();
    console.log(`${new Date().toString()} : YOUR MAID is MENYALA🔥🔥🔥🔥!`);
});

client.on("messageCreate", async (message) => {
  if (message.author.bot) return;
  if (message.content.startsWith("/")) return;

  if (
    !CHANNELS.includes(message.channelId) &&
    !message.mentions.has(client.user)
  )
    return;

  await message.channel.sendTyping();
  const sendTypingInterval = setInterval(() => {
    message.channel.sendTyping();
  }, 5000);

  const API_KEY = process.env.GOOGLE_API_KEY;
  const genAI = new GoogleGenerativeAI(API_KEY);
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    systemInstruction:
      "Your name is rere. your main language is Indonesian. you are my roommate. reply with dialog dont reply with gestures. You can describe the image",
    safetySettings: [
      {
        category: HarmCategory.HARM_CATEGORY_HARASSMENT,
        threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
      },
      {
        category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
        threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
      },
      {
        category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
        threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
      },
    ],
  });

  const channelId = message.channelId;
  let history = chatHistories.get(channelId) || [];

  // Trim history if it gets too long
  if (history.length >= MAX_HISTORY * 2) { // multiply by 2 because each interaction has user + bot message
    history = history.slice(-MAX_HISTORY * 2);
  }

  async function generateContent() {
    try {
        if (message.content === "masok") {
            message.channel.send("nice");
        } else {
            let prompt = message.content;
            let imageData = [];

            if (message.attachments.size > 0) {
              for (const [id, attachment] of message.attachments) {
                const response = await fetch(attachment.url);
                const imageBuffer = await response.arrayBuffer();
                imageData.push({
                  inlineData: {
                    data: Buffer.from(imageBuffer).toString("base64"),
                    mimeType: attachment.contentType,
                  },
                });
              }
            }

            const chat = model.startChat({
              history,
              generationConfig: {
                temperature: 1.5,
              },
            });

            let result;
            if (imageData.length > 0) {
              result = await chat.sendMessageStream([prompt, ...imageData]);
            } else {
              result = await chat.sendMessageStream(prompt);
            }

            let buffer = [];
            for await (let response of result.stream) {
              const text = await response.text();
              buffer.push(text);
            }
            const responseText = buffer.join("");
            
            // Split message if it's too long (Discord's limit is 2000 characters)
            const chunks = responseText.match(/(.|[\r\n]){1,1950}/g) || [];
            
            for (const chunk of chunks) {
                try {
                    await message.channel.send(chunk);
                } catch (sendError) {
                    console.error(`Failed to send message: ${sendError}`);
                    await message.channel.send("Maaf, ada masalah saat mengirim pesan.");
                    break;
                }
            }

            // Update history only if message was sent successfully
            history.push({
                role: "user",
                parts: imageData.length > 0 ? [{ text: prompt }, ...imageData] : [{ text: prompt }],
            });

            history.push({
                role: "model",
                parts: [{ text: responseText }],
            });

            // Ensure history doesn't exceed max length
            if (history.length > MAX_HISTORY * 2) {
              history = history.slice(-MAX_HISTORY * 2);
            }
            
            chatHistories.set(channelId, history);
          }
    } catch (error) {
        console.error(
            `${new Date().toString()} : generateContent() error:\n`,
            error
        );
        await message.channel.send("Maaf, ada kesalahan. Silakan coba lagi.");
    } finally {
        clearInterval(sendTypingInterval);
        console.log(`Message processed: ${new Date().toString()}`);
    }
  }
  generateContent();
});

client.login(process.env.DISCORD_TOKEN);

const app = express();
const port = process.env.PORT || 3000; // Use environment port or fallback to 3000

app.get('/', (req, res) => {
  const html = `
  <!DOCTYPE html>
  <html>
  <head>
    <title>Chat Logs</title>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
      body {
        background-color: #1a1a1a;
        color: #e0e0e0;
        font-family: 'Segoe UI', Arial, sans-serif;
        margin: 0;
        padding: 20px;
      }
      h1 {
        color: #00ff9d;
        text-align: center;
        border-bottom: 2px solid #333;
        padding-bottom: 10px;
      }
      h2 {
        color: #00b7ff;
        margin-top: 30px;
        border-left: 4px solid #00b7ff;
        padding-left: 10px;
      }
      .chat-entry {
        background-color: #242424;
        border-radius: 8px;
        padding: 12px;
        margin: 10px 0;
      }
      .user {
        border-left: 4px solid #00ff9d;
      }
      .bot {
        border-left: 4px solid #ff9100;
      }
      .role {
        font-weight: bold;
        color: #00ff9d;
      }
      .bot .role {
        color: #ff9100;
      }
    </style>
  </head>
  <body>
    <h1>Chat Logs</h1>
    ${Array.from(chatHistories).map(([channelId, history]) => {
      const uniqueHistory = history.filter((entry, index, self) =>
        index === self.findIndex((e) => 
          e.parts[0].text === entry.parts[0].text && e.role === entry.role
        )
      );
      
      return `
        <h2>Channel ${channelId}</h2>
        ${uniqueHistory.map(entry => `
          <div class="chat-entry ${entry.role}">
            <span class="role">${entry.role === 'user' ? 'User' : 'Bot'}:</span>
            ${entry.parts[0].text}
          </div>
        `).join('')}
      `;
    }).join('')}
  </body>
  </html>
  `;
  res.send(html);
});

// Add error handling
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).send('Something broke!');
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Log server running on port ${port}`);
});
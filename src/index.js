require("dotenv").config();
const express = require("express");
const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder } = require("discord.js");

const TOKEN = process.env.DISCORD_TOKEN || process.env.BOT_TOKEN || process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const FORUM_ID = process.env.RD_FORUM_ID || "1580330284010709102";
const API_URL = (process.env.RD_WEB_API_URL || "").replace(/\/$/, "");
const API_TOKEN = process.env.RD_API_TOKEN || "";
const PORT = Number(process.env.PORT || 3001);
const active = new Map();
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

async function syncWebsite(payload) {
  if (!API_URL || !API_TOKEN) return;
  try {
    await fetch(`${API_URL}/api/integrations/discord/duty`, {
      method: "POST",
      headers: { "content-type": "application/json", "authorization": `Bearer ${API_TOKEN}` },
      body: JSON.stringify(payload)
    });
  } catch (error) {
    console.error("Web-Synchronisierung fehlgeschlagen:", error.message);
  }
}

function panel() {
  const embed = new EmbedBuilder()
    .setColor(0xd62828)
    .setTitle("🚑 Rettungsdienst | Dienstverwaltung")
    .setDescription("Melde dich mit **Dienst beginnen** auf einem Fahrzeug an oder beende deinen Dienst. Deine Besatzung wird auf der RD-Webseite angezeigt.")
    .addFields({ name: "Ablauf", value: "1. Dienst beginnen\n2. Fahrzeug und Besatzung eintragen\n3. Dienst beenden, wenn du abmeldest" })
    .setFooter({ text: "RD Leitstelle • Dienstpanel" });
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("rd:duty:start").setLabel("Dienst beginnen").setEmoji("🚑").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId("rd:duty:stop").setLabel("Dienst beenden").setEmoji("⏹️").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("rd:duty:status").setLabel("Mein Status").setEmoji("📋").setStyle(ButtonStyle.Secondary)
  );
  return { embeds: [embed], components: [row] };
}

client.once("ready", async () => {
  console.log(`RD-Bot online: ${client.user.tag}`);
  const commands = [new SlashCommandBuilder().setName("dienst").setDescription("Öffnet das Rettungsdienst-Dienstpanel")].map(x => x.toJSON());
  try {
    const rest = new REST({ version: "10" }).setToken(TOKEN);
    if (GUILD_ID) await rest.put(Routes.applicationGuildCommands(CLIENT_ID || client.user.id, GUILD_ID), { body: commands });
    else await rest.put(Routes.applicationCommands(CLIENT_ID || client.user.id), { body: commands });
  } catch (e) { console.error("Slash-Command Registrierung:", e.message); }
});

client.on("interactionCreate", async interaction => {
  if (interaction.isChatInputCommand() && interaction.commandName === "dienst") {
    return interaction.reply({ ...panel(), ephemeral: true });
  }
  if (interaction.isButton() && interaction.customId === "rd:duty:start") {
    if (active.has(interaction.user.id)) return interaction.reply({ content: "Du bist bereits im Dienst. Beende zuerst deinen aktuellen Dienst.", ephemeral: true });
    const modal = new ModalBuilder().setCustomId("rd:duty:form").setTitle("Dienst anmelden");
    const vehicle = new TextInputBuilder().setCustomId("vehicle").setLabel("Fahrzeug (z. B. RTW 1/83/1)").setStyle(TextInputStyle.Short).setMaxLength(40).setRequired(true);
    const crew = new TextInputBuilder().setCustomId("crew").setLabel("Besatzung (Namen, durch Komma getrennt)").setStyle(TextInputStyle.Paragraph).setMaxLength(500).setRequired(true);
    const station = new TextInputBuilder().setCustomId("station").setLabel("Wache / Standort").setStyle(TextInputStyle.Short).setMaxLength(80).setRequired(false);
    modal.addComponents(new ActionRowBuilder().addComponents(vehicle), new ActionRowBuilder().addComponents(crew), new ActionRowBuilder().addComponents(station));
    return interaction.showModal(modal);
  }
  if (interaction.isModalSubmit() && interaction.customId === "rd:duty:form") {
    await interaction.deferReply({ ephemeral: true });
    const record = {
      discordUserId: interaction.user.id,
      discordName: interaction.user.username,
      vehicle: interaction.fields.getTextInputValue("vehicle").trim(),
      crew: interaction.fields.getTextInputValue("crew").trim(),
      station: interaction.fields.getTextInputValue("station").trim() || "Nicht angegeben",
      status: "Im Dienst",
      startedAt: new Date().toISOString()
    };
    active.set(interaction.user.id, record);
    let forumPostUrl = null;
    try {
      const forum = await client.channels.fetch(FORUM_ID);
      if (!forum || !forum.threads || typeof forum.threads.create !== "function") throw new Error("Die konfigurierte Forum-ID ist kein erreichbarer Discord-Forumkanal.");
      const thread = await forum.threads.create({
        name: `Dienstbeginn • ${record.vehicle} • ${record.discordName}`,
        message: { embeds: [new EmbedBuilder().setColor(0x2a9d8f).setTitle("🚑 Fahrzeug im Dienst")
          .addFields(
            { name: "Fahrzeug", value: record.vehicle, inline: true },
            { name: "Wache", value: record.station, inline: true },
            { name: "Besatzung", value: record.crew },
            { name: "Dienstbeginn", value: new Date(record.startedAt).toLocaleString("de-DE", { timeZone: "Europe/Berlin" }) },
            { name: "Gemeldet von", value: `<@${interaction.user.id}>` }
          ).setFooter({ text: "RD-Dienstverwaltung" })] }
      });
      forumPostUrl = thread.url;
    } catch (e) { console.error("Forum-Post fehlgeschlagen:", e.message); }
    record.forumPostUrl = forumPostUrl;
    await syncWebsite({ action: "start", ...record });
    return interaction.editReply({ content: `✅ **${record.vehicle}** ist jetzt als besetzt gemeldet.\nForum: ${forumPostUrl || "Nicht veröffentlicht – Forum-ID/Berechtigungen prüfen."}` });
  }
  if (interaction.isButton() && interaction.customId === "rd:duty:stop") {
    const record = active.get(interaction.user.id);
    if (!record) return interaction.reply({ content: "Du bist aktuell nicht im Dienst gemeldet.", ephemeral: true });
    active.delete(interaction.user.id);
    const endedAt = new Date().toISOString();
    await syncWebsite({ action: "stop", discordUserId: interaction.user.id, vehicle: record.vehicle, endedAt });
    try {
      const forum = await client.channels.fetch(FORUM_ID);
      const threadId = record.forumPostUrl?.match(/\/threads\/(\d+)/)?.[1];
      if (threadId) {
        const thread = await forum.threads.fetch(threadId);
        await thread.send({ content: `⏹️ **Dienst beendet** • <@${interaction.user.id}> • ${new Date(endedAt).toLocaleString("de-DE", { timeZone: "Europe/Berlin" })}` });
      }
    } catch (e) { console.error("Forum-Abmeldung:", e.message); }
    return interaction.reply({ content: `⏹️ Dein Dienst auf **${record.vehicle}** wurde beendet.`, ephemeral: true });
  }
  if (interaction.isButton() && interaction.customId === "rd:duty:status") {
    const record = active.get(interaction.user.id);
    return interaction.reply({ content: record ? `🟢 Im Dienst: **${record.vehicle}**\nBesatzung: ${record.crew}\nWache: ${record.station}` : "⚪ Du bist aktuell nicht im Dienst.", ephemeral: true });
  }
});

const app = express();
app.get("/health", (_req, res) => res.json({ ok: true, service: "rd-bot", discordReady: client.isReady() }));
app.get("/api/duty", (_req, res) => res.json([...active.values()]));
app.listen(PORT, () => console.log(`Health/API auf Port ${PORT}`));

if (!TOKEN) {
  console.error("DISCORD_TOKEN fehlt. Bitte Umgebungsvariable setzen.");
  process.exit(1);
}
client.login(TOKEN);

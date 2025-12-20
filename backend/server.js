const express = require("express");
const cors = require("cors");
// const mongoose = require("mongoose");  // you can enable if needed
const fetch = require("node-fetch");     // IMPORTANT for calling Python service

const app = express();
app.use(cors());
app.use(express.json());

// -----------------------
// ROOT ENDPOINT
// -----------------------
app.get("/", (req, res) => {
  res.json({ message: "NewsXtract backend running!" });
});

// -----------------------
// PYTHON LED SUMMARIZER ENDPOINT
// -----------------------
app.post("/summarize-url", async (req, res) => {
  try {
    const { url } = req.body;

    if (!url) {
      return res.status(400).json({ error: "URL is required" });
    }

    // Call the Python LED service (running on port 8001)
    const pythonResponse = await fetch("http://127.0.0.1:8001/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: url,
        max_input_tokens: 8192,
        max_output_tokens: 256,
      }),
    });

    const data = await pythonResponse.json();

    if (!pythonResponse.ok) {
      return res.status(500).json({ error: "Python Service Error", details: data });
    }

    res.json({
      summary: data.summary,
      model: data.model,
      device: data.device,
    });

  } catch (error) {
    console.error("Error calling LED service:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// -----------------------
// START SERVER
// -----------------------
app.listen(5000, () => console.log("Server running on port 5000"));

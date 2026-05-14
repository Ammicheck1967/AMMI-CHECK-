import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from "@google/genai";
import dotenv from 'dotenv';

dotenv.config();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route for translation
  app.post('/api/translate', async (req, res) => {
    try {
      const { text, targetLanguage = 'Chinese (Simplified)' } = req.body;
      if (!text) {
        return res.status(400).json({ error: 'Text is required' });
      }

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Translate the following text to ${targetLanguage}. Return ONLY the translated text, no explanation.\n\nText: ${text}`,
        config: {
          temperature: 0.1,
        }
      });

      res.json({ translatedText: response.text });
    } catch (error) {
      console.error('Translation error:', error);
      res.status(500).json({ error: 'Failed to translate' });
    }
  });

  // API Route for plagiarism check
  app.post('/api/plagiarism-check', async (req, res) => {
    try {
      const { text } = req.body;
      if (!text) {
        return res.status(400).json({ error: 'Text is required' });
      }

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Cross-reference the following text against all available online sources and published literature. 
        Identify if any part matches online articles, blogs, books, or famous theological works.
        Return a strict JSON format: 
        {
          "isDetected": boolean,
          "originalSource": "string or 'Unknown'",
          "similarityScore": number (0-100),
          "analysis": "Detailed explanation in Chinese identifying specific sources or authors found via web search"
        }\n\nText: ${text}`,
        config: {
          systemInstruction: "You are a professional scholarship auditor. Use Google Search to cross-reference the text with online published sources, blogs, and papers to detect potential plagiarism.",
          tools: [{ googleSearch: {} }],
          temperature: 0.1,
          responseMimeType: "application/json"
        }
      });

      res.json(JSON.parse(response.text));
    } catch (error) {
      console.error('Plagiarism check error:', error);
      res.status(500).json({ error: 'Failed to check plagiarism' });
    }
  });

  // API Route for consolidated theology and plagiarism analysis
  app.post('/api/theology-analyze', async (req, res) => {
    try {
      const { text, customSources } = req.body;
      if (!text) {
        return res.status(400).json({ error: 'Text is required' });
      }

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Analyze the following theological text for exegetical integrity, academic honesty, and multi-dimensional depth (Theological, Literary, and Historical). 
        This tool is called "两刃的‘剑’" (Double-Edged Sword), designed to verify the authenticity of biblical literature and enrich the writer's perspective.

        ${customSources ? `CRITICAL ADDITIONAL REFERENCE (USER PROVIDED):
        The user has provided the following reference materials (from NotebookLM, specific literature, or video transcripts):
        --- START CUSTOM SOURCES ---
        ${customSources}
        --- END CUSTOM SOURCES ---
        You MUST prioritize checking the main draft against these CUSTOM SOURCES for unquoted segments or lack of attribution.` : ''}

        PART 1: Plagiarism & Authenticity
        1. Check if segments match known theological works, commentaries, or web sources without attribution.
        2. ${customSources ? 'Specifically identify matches against the CUSTOM SOURCES provided above.' : 'Identify matches against available theological literature.'}
        3. Assign a "Uniqueness/Integrity Score" (0-100%).
        4. Identify matching segments and their likely sources.

        PART 2: Multi-Dimensional Analysis (Theological, Literary, Historical)
        1. Theological: Calculate "Scripture Saturation" and check for "fidelity" (orthodoxy). Identify if the text is faithful to the Word.
        2. Literary: Analyze the literary genre (e.g. Narrative, Poetry, Epistle) and rhetorical style used in the draft vs. the source scripture.
        3. Historical: Evaluate the historical-cultural context of the biblical passage of interest to ensure historical accuracy.
        4. Overlooked Insights: Identify theological, literary, or historical considerations the writer might have missed.
        5. Suggest "Strengthening Citations" for deeper logical support.

        PART 3: Citation & Footnote Analysis
        1. Scan for footnotes/citations and evaluate "Compliance Score" (0-100%).
        2. Identify formatting errors (e.g., inconsistent Chicago/Turabian style).
        3. Verify the quality and reliability of cited sources.

        Return a strict JSON format in Chinese:
        {
          "plagiarism": {
            "score": number (uniqueness percent 0-100),
            "matches": [{
              "segment": "string",
              "source": "string",
              "similarity": "string",
              "author": "string"
            }]
          },
          "footnotes": {
            "complianceScore": number (0-100),
            "styleFound": "string",
            "warnings": [{
              "citation": "string",
              "issue": "string",
              "suggestion": "string"
            }],
            "sourcesVerified": [{
              "name": "string",
              "status": "string",
              "type": "string"
            }]
          },
          "theology": {
            "saturationScore": number (0-100),
            "fidelityPercent": number (0-100),
            "alignmentMatrix": [{
              "point": "string",
              "description": "string",
              "anchor": "string",
              "bibleText": "string",
              "isWarning": boolean,
              "warningMsg": "string or null"
            }],
            "strengtheningCitations": [{
              "ref": "string",
              "text": "string"
            }],
            "commentary": [{
              "author": "string",
              "quote": "string",
              "perspective": "string (Theology/Literary/History)"
            }],
            "summaryStatement": "string in Chinese"
          }
        }\n\nText: ${text}`,
        config: {
          systemInstruction: "You are a dual-expert in theological scholarship and academic integrity. You verify both the truth of the doctrine and the honesty of the attribution.",
          temperature: 0.1,
          responseMimeType: "application/json"
        }
      });

      res.json(JSON.parse(response.text));
    } catch (error) {
      console.error('Unified analysis error:', error);
      res.status(500).json({ error: 'Failed to analyze text' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

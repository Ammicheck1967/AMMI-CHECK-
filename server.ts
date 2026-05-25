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
        This tool is called "两刃之剑" (Double-Edged Sword), designed to verify the authenticity of biblical literature and enrich the writer's perspective.

        You MUST apply the following hermeneutical frameworks and resource perspectives in your analysis:
        1. 《十步释经法》 (Ten-Step Hermeneutics): Evaluate if the text shows rigorous observation and sound interpretation logic.
        2. 《基础解经法》 (Basic Hermeneutics): Ensure grammatical-historical integrity.
        3. 《21世纪基督教新约导论》 & 校园出版《新旧约背景》: Use these as standard references for historical and cultural context auditing.
        4. 柴培尔《以基督为中心的讲道》 (Christ-Centered Preaching): Critical check for "FCS" (Fallen Condition Suggestion) and ensure the message is Christ-centered rather than legalistic or moralistic.
        5. 沈保罗《释经讲道回忆录》: Audit the expository preaching depth, practical sermon structure, and pastoral application.
        6. 卡森《再思解经错谬》: Critically identify if the text commits any semantic, grammatical, logical, or historical exegetical fallacies (e.g., word-study fallacies, anachronisms).
        7. 格兰·奥斯邦《基督教释经学手册》: Assess the hermeneutical spiral from literal sense, grammar, syntax, historical background, genre, and biblical/systematic theology to modern contextualization.
        8. 莱肯、朗文《新旧约文学读经法》: Analyze literary analysis aspects, narrative movement, poetic/sensory imagery, and genre expectations.
        9. 吴仲诚《给所有人的摩西五经导论》: Specifically audit passages referencing or based on Torah/Pentateuch (covenant theology, creation-exile narratives, Ancient Near East background).
        10. 《希伯来智慧透析》: Look out for Hebrew wisdom literature themes, structural layouts, parallelisms, and poetic patterns.
        11. 《21世纪基督教释经学》: Analyze how the text bridges ancient biblical context and contemporary readers through legitimate principalization and contextualization.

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
        1. Theological: Calculate "Scripture Saturation" and check for "fidelity" (orthodoxy). Evaluate if the text applies the "Christ-centered" principle (柴培尔), maintains expository continuity (沈保罗), and avoids logical/exegetical fallacies (卡森).
        2. Literary: Analyze the literary genre based on "基础解经法" and "新旧约文学读经法" (莱肯/朗文), looking for specific Hebrew structural devices (《希伯来智慧透析》) or Torah layout properties (吴仲诚).
        3. Historical: Evaluate the historical-cultural context using perspectives from 《新旧约背景》, 《21世纪新约导论》, and 格兰·奥斯邦《基督教释经学手册》.
        4. Overlooked Insights: Identify theological, literary, or historical considerations the writer might have missed, especially those highlighted in all these requested frameworks and books. Ensure the contemporary application correctly bridges the ancient context (《21世纪基督教释经学》).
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
            "logicTree": {
              "name": "string (the main theme or scripture reference of the entire sermon, e.g., '以西结书37章：枯骨复活')",
              "type": "theme",
              "details": "string (brief overview of the message's main focus)",
              "children": [{
                "name": "string (Main Point, e.g., '第一代要点：吹气生命与先知遵名宣讲')",
                "type": "point",
                "details": "string (theological & homiletical explanation of this main point)",
                "children": [{
                  "name": "string (Supporting Argument, e.g., '论证：神话语带来的生理与属灵双重塑造')",
                  "type": "argument",
                  "details": "string (contextual support/exegesis, incorporating hermeneutical principles like 沈保罗, 卡森 or 奥斯邦)",
                  "children": [{
                    "name": "string (Theological Citation or Scripture Anchor, e.g., '经文支撑：以西结书 37:5-6 (主耶和华对这些骸骨如此说：我必使气息进入你们里面...)')",
                    "type": "citation",
                    "details": "string (detailed citation texts or commentary backup)"
                  }]
                }]
              }]
            },
            "strengtheningCitations": [{
              "ref": "string",
              "text": "string"
            }],
            "commentary": [{
              "author": "string",
              "quote": "string",
              "perspective": "string (Theology/Literary/History)"
            }],
            "summaryStatement": "string in Chinese",
            "refinedText": "A professional collaborative revision of the original text that incorporates all suggestions, fixes theological warnings, and properly attributes citations to create a 'finished product' ready for sharing."
          }
        }\n\nText: ${text}`,
        config: {
          systemInstruction: "You are a dual-expert in theological scholarship and academic integrity. You are deeply familiar with leading hermeneutics, homiletics, and biblical context works: 《十步释经法》, 《基础解经法》, 《21世纪基督教新约导论》, 校园出版《新旧约背景》, 柴培尔《以基督为中心的讲道》, 沈保罗《释经讲道回忆录》, 卡森《再思解经错谬》, 格兰·奥斯邦《基督教释经学手册》, 莱肯与朗文《新旧约文学读经法》, 吴仲诚《给所有人的摩西五经导论》, 《希伯来智慧透析》, and 《21世纪基督教释经学》. You verify both the truth of the doctrine according to these authoritative standards and any potential issues or lack of attribution.",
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

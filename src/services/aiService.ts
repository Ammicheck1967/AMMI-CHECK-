/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export async function translateText(text: string, targetLanguage: string = 'Chinese (Simplified)') {
  try {
    const response = await fetch('/api/translate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text, targetLanguage }),
    });

    if (!response.ok) {
      throw new Error('Translation failed');
    }

    const data = await response.json();
    return data.translatedText;
  } catch (error) {
    console.error('Translation service error:', error);
    throw error;
  }
}

export async function checkPlagiarism(text: string) {
  try {
    const response = await fetch('/api/plagiarism-check', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text }),
    });

    if (!response.ok) {
      throw new Error('Plagiarism check failed');
    }

    return await response.json();
  } catch (error) {
    console.error('Plagiarism service error:', error);
    throw error;
  }
}

export async function analyzeTheology(text: string, customSources?: string) {
  try {
    const response = await fetch('/api/theology-analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text, customSources }),
    });

    if (!response.ok) {
      throw new Error('Theological analysis failed');
    }

    return await response.json();
  } catch (error) {
    console.error('Theology analysis service error:', error);
    throw error;
  }
}

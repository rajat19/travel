// Ask a local Ollama model to sanity-check data/climate.json, then apply the fixes you approve.
// Usage: npm run review-climate, then review with `git diff data/climate.json` and `npm run validate-data`.
import { readFileSync, writeFileSync } from 'node:fs';
import * as readline from 'readline';
import type { ClimateFile, CountryEntry } from '../src/lib/data';

type Months = ClimateFile[string]['monthlyData'];

const CLIMATE = 'data/climate.json';

// Configuration
const OLLAMA_URL = 'http://127.0.0.1:11434/api/generate';
const OLLAMA_MODEL = 'qwen3.5:35b';

interface MonthData {
    avgDayTemp: number;
    avgNightTemp: number;
    rainfall: number;
    bestTime: 'best' | 'okay' | 'avoid';
}

interface Modifications {
    [month: string]: Partial<MonthData>;
}

interface ValidationResult {
    isValid: boolean;
    modifications?: Modifications;
}

const askQuestion = (query: string): Promise<string> => {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });
    return new Promise(resolve => rl.question(query, ans => {
        rl.close();
        resolve(ans);
    }));
};

async function validateWithOllama(countryName: string, monthlyData: Months): Promise<ValidationResult | null> {
    const prompt = `
    You are a travel data validation assistant. I will provide you with a country and its monthly climate and tourism data.
    Please validate the average day temperature (Celsius), average night temperature (Celsius), rainfall (mm), and best time to visit rating ('best', 'okay', or 'avoid') based on the latest available real-world data.
    
    Country: ${countryName}
    Current Data: ${JSON.stringify(monthlyData)}
    
    Return ONLY a JSON object with the following schema:
    {
        "isValid": boolean (true if all data is reasonably accurate within a few degrees/mm, false if major corrections are needed),
        "modifications": {
            // Include ONLY the months that need changes, and ONLY the fields that need changes within those months.
            "MonthName": {
                "avgDayTemp": number,
                "avgNightTemp": number,
                "rainfall": number,
                "bestTime": "best" | "okay" | "avoid"
            }
        }
    }
    `;

    try {
        const response = await fetch(OLLAMA_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: OLLAMA_MODEL,
                prompt: prompt,
                format: 'json',
                stream: false
            })
        });

        if (!response.ok) {
            console.error(`Ollama API error: ${response.statusText}`);
            return null;
        }

        const data = await response.json();
        console.log("Raw Ollama Data:", JSON.stringify(data).substring(0, 200) + '...');
        
        const rawText: string = data.response || data.thinking || '';

        // Sometimes models wrap JSON in markdown blocks
        const fenced = rawText.split('```');
        const jsonStr = fenced.length >= 3 ? fenced[1].replace(/^json/, '') : rawText;
        
        return JSON.parse(jsonStr) as ValidationResult;
    } catch (error) {
        console.error('Failed to validate with Ollama. Error details:', error);
        return null;
    }
}

async function main() {
    const climate: ClimateFile = JSON.parse(readFileSync(CLIMATE, 'utf8'));
    const registry: CountryEntry[] = JSON.parse(readFileSync('data/countries.json', 'utf8'));
    const names = new Map(registry.map(c => [c.iso2, c.name]));

    const requiredUpdates: { id: string, name: string, oldData: Months, modifications: Modifications }[] = [];

    // Process a limited number of countries by default to prevent long execution times, 
    // unless the user changes this script.
    const docs = Object.entries(climate);

    console.log(`Found ${docs.length} countries. Starting validation...`);

    for (const [code, entry] of docs) {
        const data = { name: names.get(code) ?? code, monthlyData: entry.monthlyData };
        console.log(`Validating ${data.name}...`);

        const result = await validateWithOllama(data.name, data.monthlyData);

        if (result && !result.isValid && result.modifications && Object.keys(result.modifications).length > 0) {
            console.log(`Modifications found for ${data.name}.`);
            requiredUpdates.push({
                id: code,
                name: data.name,
                oldData: data.monthlyData,
                modifications: result.modifications
            });
        }
    }

    if (requiredUpdates.length === 0) {
        console.log('No modifications required for any country.');
        process.exit(0);
    }

    console.log('\n--- Review Required Modifications ---');
    for (const update of requiredUpdates) {
        console.log(`\nCountry: ${update.name}`);
        console.log(JSON.stringify(update.modifications, null, 2));
    }

    console.log('\n-------------------------------------');
    const answer = await askQuestion(`Do you want to apply these ${requiredUpdates.length} modifications to ${CLIMATE}? (y/N): `);

    if (answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes') {
        console.log('Applying updates...');
        for (const update of requiredUpdates) {
            // Merge modifications into oldData
            const newData = { ...update.oldData };
            for (const [month, changes] of Object.entries(update.modifications)) {
                if (newData[month]) {
                    newData[month] = { ...newData[month], ...changes };
                }
            }
            climate[update.id].monthlyData = newData;
            console.log(`Updated ${update.name}.`);
        }
        writeFileSync(CLIMATE, JSON.stringify(climate, null, 2) + '\n');
        console.log('All updates complete.');
    } else {
        console.log('Updates cancelled.');
    }

    process.exit(0);
}

main().catch(console.error);

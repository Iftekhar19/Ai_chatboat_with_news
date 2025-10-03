
import axios from 'axios';
import * as cheerio from "cheerio";
// import path from ('path');
import process from 'process';
import  {splitTextIntoChunks}  from "../src/helper.js";
// import crypto from ('crypto');
import { DataAPIClient } from "@datastax/astra-db-ts"
import dotenv from "dotenv";
dotenv.config()

// --- Configuration ---
// Astra DB Credentials
const ASTRA_DB_APPLICATION_TOKEN = process.env.ASTRA_DB_APPLICATION_TOKEN || "YOUR_ASTRA_DB_APPLICATION_TOKEN_HERE";
const ASTRA_DB_API_ENDPOINT = process.env.ASTRA_DB_API_ENDPOINT || "YOUR_ASTRA_DB_API_ENDPOINT_HERE";
const ASTRA_DB_COLLECTION_NAME = process.env.ASTRA_DB_COLLECTION_NAME||"news_articles";

// You need a Jina AI API key for the embeddings.
// Get one from: https://jina.ai/embeddings/
// NOTE: The free tier is sufficient for this example.
const JINA_API_KEY = process.env.JINA_API_KEY || "YOUR_JINA_API_KEY_HERE";

// List of news article URLs to scrape
const NEWS_URLS = [
    "https://www.bbc.com/news/articles/ckg3llj5nxdo",
    "https://www.bbc.com/news/articles/c78n0e83ye0o",
    "https://www.bbc.com/news/articles/c4gv881exj2o",
    "https://www.bbc.com/news/articles/c3rv981qv4go",
    "https://www.bbc.com/news/articles/c07vdx9e1ygo",
    "https://www.bbc.com/news/articles/czrp7xkd2gpo",
    "https://www.bbc.com/news/articles/ckg3llj5nxdo",
    "https://www.bbc.com/news/articles/c79ven0xxyqo",
    "https://www.bbc.com/news/articles/cz9jyzl4532o",
    "https://www.bbc.com/news/articles/cy857ddpjp4o",
    "https://www.bbc.com/news/articles/cn4l13gxy2lo",
    "https://www.bbc.com/news/articles/cj9zve281k3o",
    "https://www.bbc.com/news/articles/cvg9n760gddo",
    "https://www.bbc.com/news/articles/cqxz29pe1v0o",
    "https://www.bbc.com/news/articles/c39rz7r13meo",
    "https://www.bbc.com/news/articles/cvgn6mvvxm3o",
    "https://www.bbc.com/news/articles/ckg3l32q4yko",
    "https://www.bbc.com/news/articles/c5ye0x28vzqo",
    "https://www.bbc.com/news/articles/c80g7g5rmlno",
    "https://www.bbc.com/news/articles/cj4y2p5gge8o",
  
];

const EMBEDDING_DIMENSION = 768; // Jina embeddings-v2-base-en has 768 dimensions

// --- Core Functions ---

async function scrapeArticle(url) {
    /**
     * Scrapes the main text content from a news article URL.
     * @param {string} url - The URL of the news article.
     * @returns {Promise<string|null>} The scraped article text or null on failure.
     */
    try {
        const response = await axios.get(url, { timeout: 10000 });
        const $ = cheerio.load(response.data);

        // Find and extract the main article body.
        // This is a common pattern for news sites, but may need adjustment.
        const paragraphs = $('p').map((i, el) => $(el).text()).get();
        const articleText = paragraphs.join(' ').trim();
        
        if (!articleText) {
            console.log(`Warning: Could not find main content for ${url}. Skipping.`);
            return null;
        }

        return articleText;

    } catch (error) {
        console.error(`Error scraping ${url}: ${error.message}`);
        return null;
    }
}

// function splitTextIntoChunks(text, chunkSize = 500, overlap = 50) {
//     /**
//      * Splits a long text into smaller, overlapping chunks.
//      * @param {string} text - The text to chunk.
//      * @param {number} chunkSize - The size of each chunk.
//      * @param {number} overlap - The number of characters to overlap between chunks.
//      * @returns {string[]} An array of text chunks.
//      */
//     if (!text) {
//         return [];
//     }
        
//     const chunks = [];
//     let start = 0;
//     while (start < text.length) {
//         const end = start + chunkSize;
//         const chunk = text.substring(start, end);
//         chunks.push(chunk);
//         start += (chunkSize - overlap);
//     }
//     return chunks;
// }

export async function getEmbeddings(texts) {
    /**
     * Generates Jina AI embeddings for a list of texts.
     * @param {string[]} texts - The list of texts to embed.
     * @returns {Promise<number[][]>} A promise that resolves to an array of embeddings or an empty array on error.
     */
    if (JINA_API_KEY === "YOUR_JINA_API_KEY_HERE") {
        console.error("Please set your JINA_API_KEY. Aborting embedding generation.");
        return [];
    }
        
    const url = "https://api.jina.ai/v1/embeddings";
    const headers = {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${JINA_API_KEY}`
    };
    const data = {
        "input": texts,
        "model": "jina-embeddings-v2-base-en"
    };

    try {
        const response = await axios.post(url, data, { headers, timeout: 30000 });
        const embeddingsData = response.data?.data || [];
        const embeddings = embeddingsData.map(item => item.embedding);
        return embeddings;

    } catch (error) {
        console.error(`Error getting embeddings: ${error.message}`);
        return [];
    }
}

async function main() {
    /**
     * Main function to orchestrate the entire workflow.
     */
    
    // 1. Initialize the Astra DB client and connect
    if (ASTRA_DB_APPLICATION_TOKEN === "YOUR_ASTRA_DB_APPLICATION_TOKEN_HERE" ||
        ASTRA_DB_API_ENDPOINT === "YOUR_ASTRA_DB_API_ENDPOINT_HERE") {
        console.error("Please set your Astra DB credentials. Aborting.");
        return;
    }
    
    const client = new DataAPIClient(ASTRA_DB_APPLICATION_TOKEN);
    
    const db = client.db(ASTRA_DB_API_ENDPOINT,{
        keyspace:process.env.ASTRA_DB_NAMESPACE,
        token:ASTRA_DB_APPLICATION_TOKEN
    });
    
    // Create the collection if it does not exist
    try {
        await db.createCollection(ASTRA_DB_COLLECTION_NAME, {
            vector: {
                dimension: EMBEDDING_DIMENSION,
                metric: "cosine"
            }
        });
        console.log(`Created new collection: ${ASTRA_DB_COLLECTION_NAME}`);
    } catch (e) {
        console.log(`Using existing collection: ${ASTRA_DB_COLLECTION_NAME}`);
    }

    const collection = db.collection(ASTRA_DB_COLLECTION_NAME);
    
    let totalChunksProcessed = 0;
    for (const url of NEWS_URLS) {
        console.log(`\nProcessing URL: ${url}`);
        
        // 2. Scrape the article
        const articleText = await scrapeArticle(url);
        if (!articleText) {
            continue;
        }
            
        // 3. Split the text into chunks
        const chunks = splitTextIntoChunks(articleText);
        if (chunks.length === 0) {
            console.log(`No chunks to process for ${url}.`);
            continue;
        }
            
        console.log(`Scraped and split into ${chunks.length} chunks.`);

        // 4. Generate embeddings for the chunks
        const embeddings = await getEmbeddings(chunks);
        if (embeddings.length === 0) {
            console.log(`Failed to get embeddings for ${url}.`);
            continue;
        }

        // 5. Store embeddings and text in the collection
        try {
            // Prepare data for insertion
            const documents = chunks.map((chunk, i) => ({
                content: chunk,
                source: url,
                chunk_id: i,
                $vector: embeddings[i],
            }));
            
            // Add to the collection
            await collection.insertMany(documents);
            console.log(`Successfully stored ${documents.length} chunks from ${url} in Astra DB.`);
            totalChunksProcessed += documents.length;
            
        } catch (e) {
            console.error(`Error storing data in Astra DB: ${e.message}`);
        }
    }

    console.log(`\nProcessing complete! Stored a total of ${totalChunksProcessed} text chunks.`);

    // --- Example: Querying the database ---
    // console.log("\n--- Example Query ---");
    // const queryText = "What is the latest news on technology and artificial intelligence?";
    // console.log(`Querying for: '${queryText}'`);

    // try {
    //     // First, get the embedding for the query text
    //     const queryEmbedding = (await getEmbeddings([queryText]))[0];
        
    //     if (!queryEmbedding) {
    //         console.error("Failed to get query embedding.");
    //         return;
    //     }

    //     const results = await collection.find(null, {
    //         sort: {
    //             $vector: queryEmbedding
    //         },
    //         limit: 2
    //     }).toArray();
        
    //     console.log("\nFound the following similar documents:");
    //     for (const result of results) {
    //         console.log(`Source: ${result.source}`);
    //         console.log(`Content: ${result.content.substring(0, 150)}...`);
    //         console.log("-".repeat(20));
    //     }

    // } catch (e) {
    //     console.error(`Error querying Astra DB: ${e.message}`);
    // }
}

// main();

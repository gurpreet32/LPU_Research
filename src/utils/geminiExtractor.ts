import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';

export interface ExtractedPaperData {
  id: string;
  title: string;
  authors: string;
  year: number;
  brief: string;
  quantitativeResults: string;
  metricName: string;
  metricValue: number;
  fileName: string;
}

const EXTRACTION_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    title: {
      type: SchemaType.STRING,
      description: "The full title of the research paper. Clean and properly capitalized."
    },
    authors: {
      type: SchemaType.STRING,
      description: "The list of author names separated by commas. Format: 'First Last, First Last'."
    },
    year: {
      type: SchemaType.INTEGER,
      description: "The publication year of the paper (four-digit integer). If unknown, estimate or use 2026."
    },
    brief: {
      type: SchemaType.STRING,
      description: "A summary/brief of the research paper in exactly 90-110 words. Include the core problem, methodology, and key takeaway."
    },
    quantitativeResults: {
      type: SchemaType.STRING,
      description: "A description of the quantitative results obtained by the researchers (e.g. 'Achieved 94.5% accuracy, 12% speedup, or BLEU score of 42.1'). Be specific with metrics and numbers."
    },
    metricName: {
      type: SchemaType.STRING,
      description: "The name of the single most important quantitative metric evaluated (e.g., 'Accuracy', 'F1-Score', 'Error Rate', 'Speedup', 'BLEU'). Maximum 2-3 words."
    },
    metricValue: {
      type: SchemaType.NUMBER,
      description: "The raw numeric value of that primary metric (e.g., if Accuracy is 94.5%, write 94.5. If speedup is 1.5x, write 1.5). Do not include units or '%' symbols, just the number."
    }
  },
  required: ["title", "authors", "year", "brief", "quantitativeResults", "metricName", "metricValue"]
} as const;

/**
 * Uses Gemini API to extract structured metadata from the PDF text.
 */
export async function extractPaperMetadata(
  pdfText: string,
  fileName: string,
  apiKey: string
): Promise<ExtractedPaperData> {
  if (!apiKey) {
    throw new Error("Gemini API key is required. Please set it in Settings.");
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  // Using gemini-2.5-flash which is the latest fast model with JSON schema support
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: EXTRACTION_SCHEMA as any,
    }
  });

  const prompt = `
    Analyze the following text extracted from a research paper PDF (filename: "${fileName}").
    You must inspect the text carefully to extract the correct paper title and the names of the researchers (authors).
    
    CRITICAL INSTRUCTIONS FOR TITLE & AUTHORS:
    - Look specifically at the first page of the PDF text (look for the text under "--- PAGE 1 ---").
    - The first page contains the paper title and the author (researcher) names.
    - Extract the actual title of the paper. It is usually at the very top of the first page, in bold or large font. Do not confuse it with journal titles, conference names, or headers.
    - Extract the names of the researchers (authors). They are usually listed right below the title, often with university affiliations. Format them as a single string of names separated by commas (e.g., 'Author A, Author B, Author C').
    - Do not confuse university names (like "Lovely Professional University"), journals, or publishers with author names.
    
    Extract the following details according to the schema provided:
    1. Title of the paper.
    2. Author names separated by commas.
    3. Year of publication (4 digits).
    4. A brief about the paper of around 100 words.
    5. Quantitative results obtained by the researchers.
    6. The name of the primary evaluation metric (e.g., Accuracy, Precision, F1-Score, BLEU, latency).
    7. The numeric value of that metric.
    
    Here is the PDF content:
    --- START PDF CONTENT ---
    ${pdfText}
    --- END PDF CONTENT ---
  `;

  const result = await model.generateContent(prompt);
  const responseText = result.response.text();
  
  try {
    const parsedData = JSON.parse(responseText);
    return {
      id: Math.random().toString(36).substring(2, 9),
      title: parsedData.title || "Untitled Paper",
      authors: parsedData.authors || "Unknown Authors",
      year: Number(parsedData.year) || new Date().getFullYear(),
      brief: parsedData.brief || "No summary generated.",
      quantitativeResults: parsedData.quantitativeResults || "No quantitative results found.",
      metricName: parsedData.metricName || "Performance Score",
      metricValue: Number(parsedData.metricValue) || 0,
      fileName: fileName
    };
  } catch (e) {
    console.error("Failed to parse Gemini response as JSON:", responseText, e);
    throw new Error("Gemini returned invalid structured data. Please try again.");
  }
}

/**
 * Returns mock data for demonstration purposes, mimicking LLM extraction.
 */
export function mockExtractPaper(fileName: string): ExtractedPaperData {
  const cleanName = fileName.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ");
  
  const mockDatabase: Record<string, Partial<ExtractedPaperData>> = {
    "attention": {
      title: "Attention Is All You Need",
      authors: "Ashish Vaswani, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan N Gomez, Lukasz Kaiser, Illia Polosukhin",
      year: 2017,
      brief: "This seminal paper introduces the Transformer, a novel sequence transduction architecture based entirely on self-attention mechanisms, replacing traditional recurrent and convolutional layers. The authors demonstrate that Transformers can be trained significantly faster than architectures based on recurrent networks. By applying self-attention, the model learns global dependencies between input and output tokens efficiently. Tested on machine translation tasks, the Transformer model establishes a new state-of-the-art, showing that attention alone is highly effective for language understanding.",
      quantitativeResults: "Achieved 28.4 BLEU on WMT 2014 English-to-German (improving by 2.0 BLEU over previous state-of-the-art) and 41.8 BLEU on English-to-French translation.",
      metricName: "BLEU Score (En-De)",
      metricValue: 28.4
    },
    "resnet": {
      title: "Deep Residual Learning for Image Recognition",
      authors: "Kaiming He, Xiangyu Zhang, Shaoqing Ren, Jian Sun",
      year: 2015,
      brief: "Addressing the degradation problem in training very deep neural networks, this paper introduces deep residual learning. By reformulating layers as learning residual functions with reference to layer inputs (skip connections), the researchers show that deeper networks are easier to optimize and gain accuracy from increased depth. They construct residual networks (ResNet) up to 152 layers deep, which is 8x deeper than VGG net but with lower complexity. The architecture won first place in several major ImageNet tracks, showcasing its strength in computer vision tasks.",
      quantitativeResults: "Won 1st place in ILSVRC 2015 classification with an ultra-low 3.57% top-5 error rate on ImageNet test set, using a 152-layer architecture.",
      metricName: "ILSVRC Top-5 Error (%)",
      metricValue: 3.57
    },
    "bert": {
      title: "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding",
      authors: "Jacob Devlin, Ming-Wei Chang, Kenton Lee, Kristina Toutanova",
      year: 2018,
      brief: "This paper introduces BERT, a bidirectional language representation model pre-trained on unlabeled text using masked language modeling and next sentence prediction. Unlike previous representations that processed text left-to-right, BERT conditions on both left and right context in all layers. The pre-trained model can be fine-tuned with just one additional output layer for various tasks. BERT advances the state-of-the-art across eleven NLP tasks, including question answering and sentiment classification, showing the immense power of deep bidirectional pre-training.",
      quantitativeResults: "Obtained a GLUE score of 80.5% (7.7% absolute improvement) and achieved 86.7% accuracy on MultiGenre Natural Language Inference.",
      metricName: "GLUE Benchmark Score (%)",
      metricValue: 80.5
    },
    "yolo": {
      title: "You Only Look Once: Unified, Real-Time Object Detection",
      authors: "Joseph Redmon, Santosh Divvala, Ross Girshick, Ali Farhadi",
      year: 2016,
      brief: "This paper presents YOLO, a novel object detection architecture that reframes object detection as a single regression problem, straight from image pixels to bounding box coordinates and class probabilities. By processing the entire image in one evaluation, YOLO runs extremely fast. The base model processes images in real-time at 45 frames per second, while a smaller version (Fast YOLO) reaches 155 frames per second. YOLO makes fewer background mistakes than traditional detection methods, though it struggles with localizing small objects.",
      quantitativeResults: "Achieved 63.4 Mean Average Precision (mAP) on VOC 2007 at 45 frames per second, while Fast YOLO reached 155 FPS with 52.7 mAP.",
      metricName: "Object Detection mAP (%)",
      metricValue: 63.4
    }
  };

  // Find a matching key or generate random details
  const matchingKey = Object.keys(mockDatabase).find(key => 
    cleanName.toLowerCase().includes(key)
  );

  const base = matchingKey ? mockDatabase[matchingKey] : null;

  if (base) {
    return {
      id: Math.random().toString(36).substring(2, 9),
      title: base.title!,
      authors: base.authors!,
      year: base.year!,
      brief: base.brief!,
      quantitativeResults: base.quantitativeResults!,
      metricName: base.metricName!,
      metricValue: base.metricValue!,
      fileName: fileName
    };
  }

  // Generate generic mock data if no match is found
  const randomYears = [2020, 2021, 2022, 2023, 2024, 2025];
  const randomMetricNames = ["Accuracy (%)", "F1-Score (%)", "Mean IoU", "BLEU Score", "Execution Time (ms)"];
  const selectedMetric = randomMetricNames[Math.floor(Math.random() * randomMetricNames.length)];
  const isTime = selectedMetric.includes("Time");
  const randomMetricValue = isTime 
    ? parseFloat((50 + Math.random() * 200).toFixed(1))
    : parseFloat((75 + Math.random() * 20).toFixed(1));

  return {
    id: Math.random().toString(36).substring(2, 9),
    title: cleanName.split(" ").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") || "Sample Research Paper",
    authors: "John Doe, Jane Smith, Alex Johnson",
    year: randomYears[Math.floor(Math.random() * randomYears.length)],
    brief: `This research paper explores advanced methodologies in the field of artificial intelligence and machine learning. The authors propose a novel neural architecture designed to optimize computational efficiency while maintaining high performance. By implementing specialized layers and gradient flows, the model achieves faster convergence rates. Extensive testing on standard benchmark datasets validates the feasibility of this approach, showing strong generalization capabilities. The findings suggest a promising direction for future research in scalable model deployment and deep representation learning.`,
    quantitativeResults: `The proposed method achieves a metric value of ${randomMetricValue} on the benchmark dataset, outperforming the baseline model which scored ${isTime ? randomMetricValue + 40 : randomMetricValue - 5}.`,
    metricName: selectedMetric,
    metricValue: randomMetricValue,
    fileName: fileName
  };
}

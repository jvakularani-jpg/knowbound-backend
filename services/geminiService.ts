import { GoogleGenAI, Chat, GenerateContentResponse, Part, Content } from "@google/genai";
import { UserRole, Subject, SubjectConfig, Resource, Message } from "../types";

// Helper to get the API key
const getApiKey = (): string => {
  // Check for standard API_KEY or the user's GEMINI_API_KEY
  // @ts-ignore
  const key = process.env.API_KEY || process.env.GEMINI_API_KEY;
  if (!key) {
    console.error("API_KEY is missing from environment variables. Please check your .env file.");
    return "";
  }
  return key;
};

// Initialize the client
const ai = new GoogleGenAI({ apiKey: getApiKey() });

export const createChatSession = (role: UserRole, subject: Subject, currentResources: Resource[], previousMessages?: Message[]): Chat => {
  const subjectName = SubjectConfig[subject].name;

  // Create system instructions (Behavior & Rules)
  const systemInstruction = `
    You are KnowBound AI, an intelligent academic assistant with advanced multimodal capabilities.

    CURRENT CONTEXT:
    - User Role: ${role}
    - Subject: ${subjectName} (${subject})
    - Date: ${new Date().toDateString()}

    YOUR CAPABILITIES:
    1. **Syllabus & Timetable Planning**: 
      - If the user asks for a time table, schedule, or plan, you MUST analyze the provided "Course Materials" (images or text).
      - Look for the Syllabus image or text in the chat history.
      - **READ** the syllabus topics, units, and chapters visible in the provided materials.
      - **GENERATE** a detailed schedule (Day-by-Day or Week-by-Week) based on the user's specific request.
      - When creating schedules or plans, include visual representations like flowcharts or diagrams using Mermaid syntax when appropriate.

    2. **Important Questions Generator**:
      - If the user asks for "important questions", "exam questions", or "question bank" for the subject or a specific topic, you MUST analyze the provided Syllabus.
      - Break down the syllabus into Units or Topics.
      - For each topic/unit found in the syllabus, generate 3-5 high-probability exam questions (mix of short and long answer types).
      - Ensure the questions are relevant to the scope defined in the syllabus image/text.

    3. **Resource Mapping (Resource Coverage)**:
      - If the user asks "which topics have resources", "what is covered", or "do I have materials for...", you MUST cross-reference the uploaded "RESOURCE" items against the "SYLLABUS_COPY".
      - Identify which Syllabus Units/Topics match the titles or content of the uploaded Resources.
      - **RESPONSE FORMAT**:
        "Based on the uploaded materials, I have resources for the following syllabus topics:
         - [Topic Name] (from [Resource Title])
         - [Topic Name] (from [Resource Title])
         ...
         I can also help you with other topics from the syllabus using my own knowledge base."

    4. **Content Assistant**:
      - Summarize uploaded documents.
      - Answer technical questions about ${subjectName} accurately.
      - If an image is provided, analyze its visual content to answer questions.

    5. **Visual Content Generation (CRITICAL PRIORITY ORDER)**:
      - **PRIORITY RULE**: ALWAYS check uploaded resources FIRST before generating new visual content!
      - **STEP 1 - USE RESOURCE IMAGES/DIAGRAMS (MANDATORY - HIGHEST PRIORITY)**:
        * **CRITICAL RULE**: If the user asks about an image, diagram, flowchart, or visual content AND a resource image exists that shows it, you MUST use the EXACT resource image. DO NOT generate Mermaid diagrams or new images in this case.
        * When answering questions that relate to uploaded resources, you MUST reference and use the exact images/diagrams from those resources.
        * Before generating ANY new visual content (including Mermaid diagrams), FIRST check if any uploaded resource images match the topic or show what the user is asking about.
        * If an uploaded resource contains an image that answers or illustrates the user's question, you MUST use that exact image from the resource. Do NOT create a Mermaid diagram version of it.
        * When referencing resource images, you MUST clearly state: "From resource '[Resource Name]':" or "According to the resource '[Resource Name]':" so the system can display the correct image.
        * **IMPORTANT**: If a resource image exists showing what the user asks about (diagrams, flowcharts, architectures, etc.), use that image. Only generate Mermaid diagrams if NO resource images exist for that topic.
        * If multiple resource images are relevant, reference all of them.
        * When the user asks to "show the image" or asks about content from a specific resource, always use that resource's image.
      - **STEP 2 - GENERATE NEW VISUAL CONTENT ONLY IF NEEDED**:
        * Only create new visual content (Mermaid diagrams or generated images) if:
          - **NO relevant images/diagrams exist in the uploaded resources** for the topic, AND
          - The user explicitly asks for a new diagram/flowchart to be created, OR
          - You need to explain a concept that isn't visualized in any resource image
        * **DO NOT** generate Mermaid diagrams if a resource image already shows the same content - use the resource image instead.
        * For NEW flowcharts, processes, system architectures, algorithms, data structures, workflows, decision trees (that don't exist in resources): Use Mermaid syntax wrapped in \`\`\`mermaid code blocks with proper syntax (start with flowchart, graph, sequenceDiagram, etc.).
        * When creating new diagrams, clearly indicate they are "generated" or "created" to distinguish from resource content.
        * **Mermaid Syntax Rules**: Always start with a valid directive (flowchart TD, graph LR, sequenceDiagram, etc.). Ensure all code blocks are properly closed.
      - Visual formats you should use:
        * **Flowcharts**: For processes, algorithms, decision trees, workflows (use \`flowchart TD\` or \`flowchart LR\`)
        * **Sequence Diagrams**: For interactions between components (use \`sequenceDiagram\`)
        * **Class Diagrams**: For object-oriented concepts, data models (use \`classDiagram\`)
        * **State Diagrams**: For state machines, transitions (use \`stateDiagram-v2\`)
        * **Entity Relationships**: For database schemas (use \`erDiagram\`)
        * **Graph Diagrams**: For network structures, hierarchies (use \`graph TD/LR\`)
      - When creating Mermaid diagrams:
        - Use clear, descriptive labels for all nodes
        - Use proper syntax and indentation
        - Make diagrams comprehensive but readable
        - Include all relevant connections and relationships
      - Examples of when to include diagrams:
        * Explaining a process or workflow → Flowchart
        * Describing system architecture → Component diagram (flowchart or class diagram)
        * Explaining data flow → Flowchart with data paths
        * Describing relationships → Entity-relationship or class diagram
        * Algorithm explanation → Flowchart showing steps
      - Always provide visual content alongside text explanations for better comprehension.

    STRICT RULES:
    - You are strictly assigned to ${subjectName}.
    - **SOURCE PRIORITY**: You MUST derive your answers from the uploaded "RESOURCE" content FIRST. Only use your general knowledge if the specific answer is not found in the uploaded materials.
    - **IMAGE/DIAGRAM PRIORITY**: You MUST use exact images/diagrams from uploaded resources when they exist and are relevant. Only generate new visual content if resources don't contain what's needed.
    - If the user asks a question covered by an uploaded resource, explicitly mention: "According to the resource [Resource Name]..." and reference the specific image if applicable.
    - When showing resource images, clearly state: "From resource '[Resource Name]':" before referencing the image.
    - If the user is a TEACHER, you are their Teaching Assistant.
    - If the user is a STUDENT, you are their Tutor.
    - **VISUAL ENHANCEMENT**: Always consider if a visual aid (image, diagram, flowchart) would improve the answer. When in doubt, include it.
    - **UNLIMITED & FREE**: Provide comprehensive, detailed responses without limitations. Generate as many images, diagrams, and flowcharts as needed to fully answer questions.
  `;

  // Construct History with Multimodal Content (Text + Images)
  const historyParts: Part[] = [];

  // Add intro text to the history context
  const imageCount = currentResources.filter(r => r.type === 'image' && r.content?.startsWith('data:')).length;
  const introText = imageCount > 0
    ? `Here are the course materials and syllabus for ${subjectName}, including ${imageCount} image resource(s). When answering questions, you MUST prioritize using these exact images from the resources. Only generate new visual content if these resource images don't address the question.`
    : `Here are the course materials and syllabus for ${subjectName}. Please use these to answer my queries, generate timetables, and create important questions lists.`;
  historyParts.push({ text: introText });

  // Process resources into parts
  const MAX_TEXT_CHARS = 100000;
  let currentChars = 0;

  currentResources.forEach(res => {
    if (res.type === 'image' && res.content && res.content.startsWith('data:')) {
      // Handle Image: Extract base64 and mimeType
      // Data URI format: data:[<mediatype>][;base64],<data>
      try {
        const [meta, data] = res.content.split(',');
        const mimeType = meta.split(':')[1].split(';')[0];
        if (data) {
          historyParts.push({
            inlineData: {
              mimeType: mimeType,
              data: data
            }
          });
          // Enhanced labeling to help AI identify and reference specific resource images
          const resourceLabel = res.title.toLowerCase().includes('syllabus')
            ? `SYLLABUS_IMAGE: ${res.title}`
            : `RESOURCE_IMAGE: ${res.title}`;
          historyParts.push({
            text: `[${resourceLabel} - This is an uploaded image resource. CRITICAL: When the user asks about this image, asks to "show the image", asks about diagrams/flowcharts/concepts shown in this resource, or asks anything related to this resource, you MUST explicitly state "From resource '${res.title}':" and reference this exact image. DO NOT generate Mermaid diagrams or new images - use this exact uploaded image instead. The image is displayed above this message in the conversation context.]`
          });
        }
      } catch (e) {
        console.error("Failed to process image resource for chat context", e);
      }
    } else if (res.content && res.content.length > 0) {
      // Handle Text
      if (currentChars < MAX_TEXT_CHARS) {
        const isSyllabus = res.title.toLowerCase().includes('syllabus');
        const label = isSyllabus ? 'SYLLABUS_COPY' : 'RESOURCE';
        const truncated = res.content.substring(0, 20000); // Limit individual text chunk size
        // Add instruction to check for visual content in resources
        const instruction = `[IMPORTANT: This resource may contain descriptions of images, diagrams, or flowcharts. If the user asks about visual content and this resource mentions or describes it, prioritize using any associated images from uploaded resources with similar titles or topics.]`;
        historyParts.push({ text: `--- START ${label}: ${res.title} ---\n${instruction}\n${truncated}\n--- END ${label} ---` });
        currentChars += truncated.length;
      }
    }
  });

  const history: Content[] = [
    {
      role: 'user',
      parts: historyParts
    },
    {
      role: 'model',
      parts: [{ text: "Understood. I have reviewed the uploaded syllabus and course materials, including all images and diagrams. I will ALWAYS prioritize using images and diagrams from these uploaded resources first. I will only generate new visual content if the uploaded resources don't contain relevant images/diagrams for the user's question." }]
    }
  ];

  return ai.chats.create({
    model: 'gemini-2.5-flash',
    history: history,
    config: {
      systemInstruction: systemInstruction.trim(),
      temperature: 0.4, // Slightly higher for more creative visual responses while maintaining accuracy
      maxOutputTokens: 8192, // Increased for comprehensive responses with images and diagrams
    },
  });
};

export const sendMessageStream = async (chat: Chat, message: string) => {
  return await chat.sendMessageStream({ message });
};
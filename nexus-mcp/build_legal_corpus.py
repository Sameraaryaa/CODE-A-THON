import os
import sys
import glob
import json
import uuid
import chromadb
from chromadb.utils import embedding_functions

# Reconfigure stdout to use UTF-8 encoding on Windows to prevent UnicodeEncodeError
if hasattr(sys.stdout, 'reconfigure'):
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

try:
    import google.generativeai as genai
    google_genai_available = True
except ImportError:
    google_genai_available = False

def chunk_by_words(text, max_words=400, overlap=50):
    """
    Standard approximation: 400 words is a robust and safe equivalent for a 500-token chunk.
    Includes an overlap of 50 words to maintain semantic continuity across boundaries.
    """
    words = text.split()
    chunks = []
    i = 0
    while i < len(words):
        chunk_words = words[i : i + max_words]
        chunks.append(" ".join(chunk_words))
        if len(chunk_words) < max_words:
            break
        i += (max_words - overlap)
    return chunks

def main():
    print("🚀 Initiating NEXUS Tribunal Legal Corpus Builder...")
    
    # 1. Load environment variables
    # Read .env file manually if needed, since os.environ is standard
    api_key = os.environ.get("GEMINI_API_KEY")
    
    # Simple manual fallback to read .env if running from terminal directly
    if not api_key and os.path.exists(".env"):
        with open(".env", "r") as f:
            for line in f:
                if line.startswith("GEMINI_API_KEY="):
                    api_key = line.strip().split("=")[1].strip()
                    break

    online_mode = False
    if google_genai_available and api_key:
        try:
            genai.configure(api_key=api_key)
            # Quick test of the embedding model
            genai.embed_content(
                model="models/text-embedding-004",
                content="test connection",
                task_type="retrieval_document"
            )
            online_mode = True
            print("🌐 Connection verified: Using Google Gemini 'text-embedding-004' for remote vector embeddings.")
        except Exception as e:
            print(f"⚠️ Gemini embedding API connection failed: {e}. Switching to offline mode.")
    else:
        if not google_genai_available:
            print("⚠️ 'google-generativeai' python package not installed. Switching to offline mode.")
        else:
            print("⚠️ GEMINI_API_KEY not found in environment. Switching to offline mode.")

    # 2. Setup Persistent ChromaDB Client
    # Separate from identity card corpus; save to local persistent directory 'chroma_db'
    db_path = os.path.join(os.getcwd(), "chroma_db")
    print(f"💾 Connecting to persistent ChromaDB at: {db_path}")
    chroma_client = chromadb.PersistentClient(path=db_path)

    # 3. Choose Embedding Function based on online/offline state
    class GeminiEmbeddingFunction(chromadb.EmbeddingFunction):
        def __call__(self, input: chromadb.Documents) -> chromadb.Embeddings:
            embeddings = []
            for text in input:
                res = genai.embed_content(
                    model="models/text-embedding-004",
                    content=text,
                    task_type="retrieval_document"
                )
                embeddings.append(res['embedding'])
            return embeddings

    if online_mode:
        embedding_fn = GeminiEmbeddingFunction()
    else:
        # Offline mode: Use local SentenceTransformers nomic-embed-text-v1 or default MiniLM embedder
        try:
            from sentence_transformers import SentenceTransformer
            print("💾 Offline mode: Attempting to load local nomic-ai/nomic-embed-text-v1 transformer.")
            class NomicOfflineEmbeddingFunction(chromadb.EmbeddingFunction):
                def __init__(self):
                    self.model = SentenceTransformer("nomic-ai/nomic-embed-text-v1", trust_remote_code=True)
                def __call__(self, input: chromadb.Documents) -> chromadb.Embeddings:
                    prefixed = ["search_document: " + doc for doc in input]
                    embeddings = self.model.encode(prefixed, convert_to_numpy=True).tolist()
                    return embeddings
            embedding_fn = NomicOfflineEmbeddingFunction()
        except Exception as e:
            print(f"⚠️ Local nomic loader failed: {e}. Falling back to default Chroma local MiniLM-L6-V2 embedder.")
            embedding_fn = embedding_functions.DefaultEmbeddingFunction()

    # 4. Create or recreate collection
    collection_name = "legal_document_corpus"
    try:
        # Delete existing collection to avoid duplicated data and ensure fresh build
        chroma_client.delete_collection(collection_name)
        print(f"🧹 Cleaned existing '{collection_name}' collection for fresh indexing.")
    except Exception:
        pass

    collection = chroma_client.create_collection(
        name=collection_name,
        embedding_function=embedding_fn
    )

    # 5. Read, chunk, and index text corpus files
    corpus_dir = os.path.join(os.getcwd(), "legal_corpus")
    if not os.path.exists(corpus_dir):
        print(f"❌ Error: legal_corpus directory not found at {corpus_dir}")
        sys.exit(1)

    txt_files = glob.glob(os.path.join(corpus_dir, "*.txt"))
    if not txt_files:
        print(f"❌ Error: No .txt files found in {corpus_dir}")
        sys.exit(1)

    total_chunks = 0
    print(f"📚 Found {len(txt_files)} legal files to index.")

    for file_path in txt_files:
        filename = os.path.basename(file_path)
        print(f"📖 Processing {filename}...")
        
        with open(file_path, "r", encoding="utf-8") as f:
            content = f.read()
            
        chunks = chunk_by_words(content, max_words=400, overlap=50)
        print(f"   - Split into {len(chunks)} chunks.")
        
        ids = []
        documents = []
        metadatas = []
        
        for idx, chunk in enumerate(chunks):
            ids.append(f"{filename}_chunk_{idx}_{uuid.uuid4().hex[:6]}")
            documents.append(chunk)
            metadatas.append({
                "source_file": filename,
                "chunk_index": idx,
                "category": filename.split(".")[0]
            })
            
        # Add to Chroma collection
        if documents:
            collection.add(
                ids=ids,
                documents=documents,
                metadatas=metadatas
            )
            total_chunks += len(documents)

    print("\n🎉 INDEXING COMPLETE! 🎉")
    print(f"📈 Total Chunks Indexed in ChromaDB: {total_chunks}")
    print(f"📂 Collection Registered: '{collection_name}'")

if __name__ == "__main__":
    main()

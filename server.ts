import express from "express";
import path from "path";
import cors from "cors";
import cookieParser from "cookie-parser";
import { google } from "googleapis";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(cookieParser());

// Custom mime type for our lightweight docs
const MIME_TYPE = "application/vnd.lightweight-docs";

// Helper to get Google Drive API client
const getDrive = (token: string) => {
  const oauth2Client = new google.auth.OAuth2();
  oauth2Client.setCredentials({ access_token: token });
  return google.drive({ version: "v3", auth: oauth2Client });
};

// Middleware to extract token
const authMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing or invalid authorization header" });
    return;
  }
  const token = authHeader.split(" ")[1];
  (req as any).token = token;
  next();
};

// API: List files
app.get("/api/files", authMiddleware, async (req, res) => {
  try {
    const drive = getDrive((req as any).token);
    
    const queryParts = ["trashed=false"];
    const folderId = req.query.folderId as string;
    
    if (folderId) {
      queryParts.push(`'${folderId}' in parents`);
    } else {
      queryParts.push(`'root' in parents`);
    }

    const searchQuery = req.query.q as string;
    if (searchQuery) {
      queryParts.push(`name contains '${searchQuery}'`);
    }

    const response = await drive.files.list({
      q: queryParts.join(" and "),
      fields: "files(id, name, mimeType, modifiedTime, createdTime, starred, parents, size)",
      orderBy: "folder, modifiedTime desc",
    });

    res.json(response.data.files || []);
  } catch (error: any) {
    console.error("List files error:", error);
    res.status(500).json({ error: error.message });
  }
});

// API: List starred files
app.get("/api/files/starred", authMiddleware, async (req, res) => {
  try {
    const drive = getDrive((req as any).token);
    
    const response = await drive.files.list({
      q: "starred=true and trashed=false",
      fields: "files(id, name, mimeType, modifiedTime, createdTime, starred, parents, size)",
      orderBy: "modifiedTime desc",
    });

    res.json(response.data.files || []);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// API: List trash files
app.get("/api/files/trash", authMiddleware, async (req, res) => {
  try {
    const drive = getDrive((req as any).token);
    
    const response = await drive.files.list({
      q: "trashed=true",
      fields: "files(id, name, mimeType, modifiedTime, createdTime, starred, parents, size)",
      orderBy: "modifiedTime desc",
    });

    res.json(response.data.files || []);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// API: Get file metadata
app.get("/api/files/:id/meta", authMiddleware, async (req, res) => {
  try {
    const drive = getDrive((req as any).token);
    const response = await drive.files.get({
      fileId: req.params.id,
      fields: "id, name, mimeType, modifiedTime, createdTime, starred, parents, size",
    });
    res.json(response.data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// API: Get file content
app.get("/api/files/:id/content", authMiddleware, async (req, res) => {
  try {
    const drive = getDrive((req as any).token);
    const meta = await drive.files.get({
      fileId: req.params.id,
      fields: "mimeType"
    });

    if (meta.data.mimeType === "application/vnd.google-apps.document") {
      // Export Google Doc to HTML
      const response = await drive.files.export({
        fileId: req.params.id,
        mimeType: "text/html",
      }, { responseType: "text" });
      res.send(response.data);
    } else {
      // Standard file download
      const response = await drive.files.get({
        fileId: req.params.id,
        alt: "media",
      }, { responseType: "text" });
      res.send(response.data);
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// API: Stream file (for audio/video)
app.get("/api/files/:id/stream", async (req, res) => {
  try {
    const token = req.query.token as string;
    if (!token) {
      res.status(401).json({ error: "Missing token" });
      return;
    }
    const drive = getDrive(token);
    
    const headers: any = {};
    if (req.headers.range) {
      headers.Range = req.headers.range;
    }

    const response = await drive.files.get(
      { fileId: req.params.id, alt: "media" },
      { responseType: "stream", headers }
    );
    
    if (response.status) res.status(response.status);
    
    const headersToForward = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
    headersToForward.forEach(h => {
      if (response.headers[h]) {
        res.setHeader(h, response.headers[h]);
      }
    });

    response.data.on('error', (err: any) => {
      console.error('Stream error:', err);
      if (!res.headersSent) {
        res.status(500).end();
      }
    });

    response.data.pipe(res);
  } catch (error: any) {
    console.error("Stream file error:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: error.message });
    }
  }
});

// API: Create file
app.post("/api/files", authMiddleware, async (req, res) => {
  try {
    const drive = getDrive((req as any).token);
    const { name, folderId, isFolder, content } = req.body;

    const fileMetadata: any = {
      name,
      mimeType: isFolder ? "application/vnd.google-apps.folder" : MIME_TYPE,
    };

    if (folderId) {
      fileMetadata.parents = [folderId];
    }

    let media;
    if (!isFolder && content) {
      media = {
        mimeType: "application/json", // Store content as JSON
        body: content,
      };
    } else if (!isFolder) {
      media = {
        mimeType: "application/json",
        body: JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] }), // Empty tiptap document
      };
    }

    const response = await drive.files.create({
      requestBody: fileMetadata,
      media: media,
      fields: "id, name, mimeType, modifiedTime, createdTime, starred, parents, size",
    });

    res.json(response.data);
  } catch (error: any) {
    console.error("Create file error:", error);
    res.status(500).json({ error: error.message });
  }
});

// API: Update file
app.patch("/api/files/:id", authMiddleware, async (req, res) => {
  try {
    const drive = getDrive((req as any).token);
    const { name, content, starred, trashed, addParents, removeParents } = req.body;

    const fileMetadata: any = {};
    if (name) fileMetadata.name = name;
    if (starred !== undefined) fileMetadata.starred = starred;
    if (trashed !== undefined) fileMetadata.trashed = trashed;

    let media;
    if (content) {
      media = {
        mimeType: "application/json",
        body: typeof content === 'string' ? content : JSON.stringify(content),
      };
    }

    const response = await drive.files.update({
      fileId: req.params.id,
      requestBody: Object.keys(fileMetadata).length > 0 ? fileMetadata : undefined,
      media,
      addParents,
      removeParents,
      fields: "id, name, mimeType, modifiedTime, createdTime, starred, parents, size",
    });

    res.json(response.data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// API: Delete file permanently
app.delete("/api/files/:id", authMiddleware, async (req, res) => {
  try {
    const drive = getDrive((req as any).token);
    await drive.files.delete({ fileId: req.params.id });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Vite middleware for development
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

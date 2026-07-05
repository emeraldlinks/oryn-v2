import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { chat, PROVIDER_MODELS } from "@/lib/ai/providers";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { provider, apiKey, baseUrl, modelName } = await req.json();
    if (!provider || !apiKey) {
      return NextResponse.json({ error: "Provider and API key are required" }, { status: 400 });
    }

    const config = {
      provider,
      apiKey,
      baseUrl: baseUrl || undefined,
      modelName: modelName || undefined,
    };
    // console.log("Testing AI provider connection with config:", config);

    const result = await chat(
      [{ role: "user", content: "Reply with exactly: OK" }],
      config,
      { maxTokens: 10 }
    );

    return NextResponse.json({
      success: true,
      provider: result.provider,
      model: result.model,
      message: "Connection successful",
    });
  } catch (err: any) {
    return NextResponse.json({
      success: false,
      error: err.message || "Connection failed",
    });
  }
}

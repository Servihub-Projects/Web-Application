import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/src/lib/prisma";
import { getClientIp, isRateLimited, RATE_LIMIT_MESSAGE } from "@/src/lib/rate-limit";

function hashToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function POST(request: NextRequest) {
  try {
    const { token, email, password } = await request.json();

    if ([token, email, password].some((value) => typeof value !== "string" || !value)) {
      return NextResponse.json(
        { error: "Token, email, and new password are required." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    if (await isRateLimited("reset-ip", await getClientIp(), 20, 60)) {
      return NextResponse.json({ error: RATE_LIMIT_MESSAGE }, { status: 429 });
    }

    const tokenHash = hashToken(token);
    const passwordHash = await bcrypt.hash(password, 12);

    const reset = await prisma.$transaction(async (tx) => {
      // Claiming the token and checking it in one statement stops a link being used twice at once.
      const claimed = await tx.passwordResetToken.updateMany({
        where: { tokenHash, used: false, expiresAt: { gt: new Date() }, user: { email } },
        data: { used: true },
      });
      if (claimed.count !== 1) return false;

      await tx.user.update({
        where: { email },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      });
      return true;
    });

    if (!reset) {
      return NextResponse.json(
        { error: "This reset link is invalid or has expired." },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Reset password error:", error);
    return NextResponse.json(
      { error: "Something went wrong. Please try again later." },
      { status: 500 }
    );
  }
}

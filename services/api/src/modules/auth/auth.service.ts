import { Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import * as argon2 from "argon2";
import { randomBytes } from "node:crypto";

import { PrismaService } from "../../prisma/prisma.service";
import { UsersService } from "../users/users.service";
import { ApiError, ErrorCodes, SignupRequest, LoginRequest, OAuthLoginRequest, AuthResponse, UserSummary } from "@avd/shared-types";

export interface JwtPayload {
  sub: string;
  email: string;
  tier: string;
  orgId: string | null;
  iat?: number;
  exp?: number;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async signup(input: SignupRequest): Promise<AuthResponse> {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (existing) {
      throw new ApiError(409, ErrorCodes.CONFLICT, "Email already registered");
    }
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const user = await this.prisma.user.create({
      data: {
        email: input.email.toLowerCase(),
        name: input.name,
        passwordHash,
        preferences: { create: {} },
      },
    });
    return this.issueTokensFor(user.id, user.email, user.tier, null);
  }

  async login(input: LoginRequest): Promise<AuthResponse> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (!user || !user.passwordHash) {
      throw new ApiError(401, ErrorCodes.UNAUTHORIZED, "Invalid email or password");
    }
    const ok = await argon2.verify(user.passwordHash, input.password);
    if (!ok) {
      throw new ApiError(401, ErrorCodes.UNAUTHORIZED, "Invalid email or password");
    }
    return this.issueTokensFor(user.id, user.email, user.tier, null);
  }

  async oauthLogin(input: OAuthLoginRequest): Promise<AuthResponse> {
    const profile = await this.verifyGoogleIdToken(input.idToken);
    const email = profile.email.toLowerCase();
    let user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          name: profile.name,
          avatarUrl: profile.picture,
          emailVerified: true,
          preferences: { create: {} },
        },
      });
    }
    await this.prisma.oAuthAccount.upsert({
      where: { provider_providerId: { provider: input.provider, providerId: profile.sub } },
      update: {},
      create: { userId: user.id, provider: input.provider, providerId: profile.sub },
    });
    return this.issueTokensFor(user.id, user.email, user.tier, null);
  }

  async refresh(refreshToken: string): Promise<AuthResponse> {
    const session = await this.prisma.session.findUnique({ where: { refreshToken } });
    if (!session || session.expiresAt < new Date()) {
      throw new ApiError(401, ErrorCodes.UNAUTHORIZED, "Invalid or expired refresh token");
    }
    const user = await this.prisma.user.findUnique({ where: { id: session.userId } });
    if (!user) {
      throw new ApiError(401, ErrorCodes.UNAUTHORIZED, "User not found");
    }
    // Rotate
    await this.prisma.session.delete({ where: { id: session.id } });
    return this.issueTokensFor(user.id, user.email, user.tier, null);
  }

  async logout(refreshToken: string | undefined) {
    if (!refreshToken) return;
    await this.prisma.session.deleteMany({ where: { refreshToken } });
  }

  async verifyAccessToken(token: string): Promise<JwtPayload> {
    try {
      return await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new ApiError(401, ErrorCodes.UNAUTHORIZED, "Invalid access token");
    }
  }

  private async issueTokensFor(userId: string, email: string, tier: string, orgId: string | null): Promise<AuthResponse> {
    const accessToken = await this.jwt.signAsync({ sub: userId, email, tier, orgId });
    const refreshToken = randomBytes(48).toString("base64url");
    const refreshTtl = this.parseDuration(this.config.get<string>("JWT_REFRESH_EXPIRES_IN", "30d"));
    const expiresAt = new Date(Date.now() + refreshTtl);
    await this.prisma.session.create({
      data: { userId, refreshToken, expiresAt },
    });
    const accessTtl = this.parseDuration(this.config.get<string>("JWT_EXPIRES_IN", "15m"));
    const user = await this.users.findById(userId);
    return {
      user: this.toSummary(user),
      tokens: { accessToken, refreshToken, expiresIn: Math.floor(accessTtl / 1000) },
    };
  }

  private toSummary(user: Awaited<ReturnType<UsersService["findById"]>>): UserSummary {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      tier: user.tier as unknown as UserSummary["tier"],
      createdAt: user.createdAt.toISOString(),
    };
  }

  private parseDuration(value: string): number {
    const m = /^(\d+)([smhd])$/.exec(value.trim());
    if (!m) return 15 * 60 * 1000;
    const n = Number(m[1]);
    switch (m[2]) {
      case "s":
        return n * 1000;
      case "m":
        return n * 60 * 1000;
      case "h":
        return n * 60 * 60 * 1000;
      case "d":
        return n * 24 * 60 * 60 * 1000;
      default:
        return 15 * 60 * 1000;
    }
  }

  private async verifyGoogleIdToken(idToken: string): Promise<{ sub: string; email: string; name?: string; picture?: string }> {
    const clientId = this.config.get<string>("GOOGLE_CLIENT_ID");
    if (!clientId) {
      throw new ApiError(500, ErrorCodes.INTERNAL, "Google OAuth not configured");
    }
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!res.ok) {
      throw new UnauthorizedException("Invalid Google ID token");
    }
    const data = (await res.json()) as Record<string, unknown>;
    if (data.aud !== clientId) {
      throw new UnauthorizedException("Token audience mismatch");
    }
    if (data.email_verified !== "true" && data.email_verified !== true) {
      throw new UnauthorizedException("Google email is not verified");
    }
    return {
      sub: String(data.sub),
      email: String(data.email),
      name: data.name ? String(data.name) : undefined,
      picture: data.picture ? String(data.picture) : undefined,
    };
  }
}

import { Injectable } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ConfigService } from "@nestjs/config";
import { Strategy, VerifyCallback } from "passport-google-oauth20";

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, "google") {
  constructor(config: ConfigService) {
    const clientID = config.get<string>("GOOGLE_CLIENT_ID", "");
    const clientSecret = config.get<string>("GOOGLE_CLIENT_SECRET", "");
    const callbackURL = config.get<string>("OAUTH_REDIRECT_URL", "http://localhost:3000/auth/oauth/callback");
    if (!clientID || !clientSecret) {
      // Skip initialization; routes will fail safely.
      super({ clientID: "disabled", clientSecret: "disabled", callbackURL });
      return;
    }
    super({ clientID, clientSecret, callbackURL, scope: ["email", "profile"] });
  }

  async validate(_accessToken: string, _refreshToken: string, profile: unknown, done: VerifyCallback) {
    done(null, profile);
  }
}

import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { AuthService } from "./auth.service";
import { LoginRequest, OAuthLoginRequest, RefreshTokenRequest, SignupRequest } from "@avd/shared-types";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("signup")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  signup(@Body() body: SignupRequest) {
    return this.auth.signup(body);
  }

  @Post("login")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  login(@Body() body: LoginRequest) {
    return this.auth.login(body);
  }

  @Post("oauth/:provider")
  @HttpCode(200)
  oauthLogin(@Body() body: OAuthLoginRequest) {
    return this.auth.oauthLogin(body);
  }

  @Post("refresh")
  @HttpCode(200)
  refresh(@Body() body: RefreshTokenRequest) {
    return this.auth.refresh(body.refreshToken);
  }

  @Post("logout")
  @HttpCode(204)
  logout(@Body() body: RefreshTokenRequest) {
    return this.auth.logout(body.refreshToken);
  }
}

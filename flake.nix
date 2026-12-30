{
  description = "nightfall-app — Rust/WASM engine + Vite + TypeScript (pnpm)";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
  };

  outputs = {nixpkgs, ...}: let
    systems = ["aarch64-darwin" "x86_64-darwin" "x86_64-linux" "aarch64-linux"];
    forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
  in {
    devShells = forAllSystems (pkgs: {
      default = pkgs.mkShell {
        packages = with pkgs; [
          nodejs
          pnpm
          just
          rustc
          cargo
          rustup
        ];
      };
    });

    formatter = forAllSystems (pkgs: pkgs.nixfmt-rfc-style);
  };
}

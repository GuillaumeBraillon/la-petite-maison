import { LogOut, RefreshCw, WifiOff } from "lucide-react";
import type { ConnectionErrorViewProps } from "../../componentProps";
import { Button } from "../ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/Card";

/** L'accès n'a pas pu être vérifié (réseau, panne) : à ne pas confondre avec un accès refusé (AUDIT I8). */
export const ConnectionErrorView = ({ message, onRetry, onLogout }: ConnectionErrorViewProps) => (
  <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
    <Card className="max-w-md w-full">
      <CardHeader className="text-center">
        <div className="bg-amber-100 text-amber-700 w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-5">
          <WifiOff size={40} />
        </div>
        <CardTitle className="text-2xl">Connexion impossible</CardTitle>
        <p role="alert" className="text-sm text-gray-600 mt-2 px-4">
          Votre accès n&apos;a pas pu être vérifié. Vérifiez votre connexion internet, puis réessayez.
        </p>
      </CardHeader>

      <CardContent className="space-y-3">
        <Button onClick={onRetry} className="w-full">
          <RefreshCw size={16} />
          Réessayer
        </Button>
        <Button onClick={onLogout} variant="secondary" className="w-full">
          <LogOut size={16} />
          Se déconnecter
        </Button>
        <p className="text-xs text-gray-400 text-center break-words">Détail : {message}</p>
      </CardContent>
    </Card>
  </div>
);

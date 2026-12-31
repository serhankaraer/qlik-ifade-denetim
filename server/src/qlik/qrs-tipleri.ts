export interface ReadInfo {
  endpoint: string;
  ms: number;
  /** tümü okundu (false: yalnız değişenler) */
  full: boolean;
  /** QRS'ten gelen kayıt sayısı */
  rows: number;
  /** önbellektekinden farklı çıkan ya da silinen kayıt var */
  changed: boolean;
}

export interface QrsApp {
  id: string;
  name: string;
  modifiedDate?: string;
  modifiedByUserName?: string;
  lastReloadTime?: string;
  fileSize?: number;
  published?: boolean;
  stream?: { id?: string; name?: string } | null;
  owner?: { userDirectory?: string; userId?: string; name?: string } | null;
}

/** /qrs/app/object: sayfa, ana öğe, değişken... (sayfadaki grafikler sayfa kaydının içindedir) */
export interface QrsAppObject {
  id: string;
  objectType?: string;
  modifiedDate?: string;
  modifiedByUserName?: string;
  /** false: kişisel ya da topluluk sayfası */
  approved?: boolean;
  app?: { id?: string } | null;
}

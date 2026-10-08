import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:sqflite_sqlcipher/sqflite.dart';

import 'api_client.dart';
import 'offline_encryption_key.dart';
import 'offline_media_store.dart';

class OfflineStore {
  OfflineStore._();
  static final OfflineStore instance = OfflineStore._();
  Database? _database;
  Future<Database>? _databaseFuture;

  Future<Database> get _db async {
    if (_database != null) return _database!;
    final pending = _databaseFuture ??= _openDatabase();
    try {
      return _database = await pending;
    } catch (_) {
      _databaseFuture = null;
      rethrow;
    }
  }

  Future<Database> _openDatabase() async {
    final directory = await getApplicationDocumentsDirectory();
    final encryptedPath = p.join(directory.path, 'pmoc_offline_encrypted.db');
    final legacyPath = p.join(directory.path, 'pmoc_offline.db');
    final migrationPath = p.join(directory.path, 'pmoc_offline_migration.db');
    final password = await OfflineEncryptionKey.databasePassword();

    if (await File(encryptedPath).exists()) {
      Database? database;
      try {
        database = await _openEncrypted(encryptedPath, password);
      } catch (_) {
        if (!await File(legacyPath).exists()) rethrow;
        // A prior interrupted migration may leave a partial encrypted copy.
        await _deleteDatabaseFiles(encryptedPath);
      }
      if (database != null) {
        await OfflineMediaStore.migrateExistingFiles();
        await _deleteDatabaseFiles(legacyPath);
        return database;
      }
    }

    if (await File(migrationPath).exists()) {
      await _deleteDatabaseFiles(migrationPath);
    }
    if (!await File(legacyPath).exists()) {
      final database = await _openEncrypted(encryptedPath, password);
      await OfflineMediaStore.migrateExistingFiles();
      return database;
    }

    // Copy the old plaintext database first; keep it intact if migration fails.
    final legacy = await openDatabase(legacyPath);
    final tables = ['route_snapshots', 'drafts', 'outbox'];
    final rows = <String, List<Map<String, Object?>>>{};
    try {
      for (final table in tables) {
        final exists = await legacy.rawQuery(
          "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
          [table],
        );
        rows[table] = exists.isEmpty ? [] : await legacy.query(table);
      }
    } finally {
      await legacy.close();
    }

    final migrated = await openDatabase(
      migrationPath,
      password: password,
      version: 1,
      onCreate: (db, _) async {
        await _createSchema(db, 1);
      },
    );
    var migrationClosed = false;
    try {
      await migrated.transaction((tx) async {
        for (final table in tables) {
          for (final row in rows[table]!) {
            await tx.insert(
              table,
              row,
              conflictAlgorithm: ConflictAlgorithm.replace,
            );
          }
        }
      });
      await migrated.close();
      migrationClosed = true;
      await File(migrationPath).rename(encryptedPath);
      final encrypted = await _openEncrypted(encryptedPath, password);
      await OfflineMediaStore.migrateExistingFiles();
      await _deleteDatabaseFiles(legacyPath);
      return encrypted;
    } catch (_) {
      if (!migrationClosed) await migrated.close();
      await _deleteDatabaseFiles(migrationPath);
      rethrow;
    }
  }

  Future<Database> _openEncrypted(String path, String password) => openDatabase(
    path,
    password: password,
    version: 1,
    onCreate: _createSchema,
  );

  Future<void> _createSchema(Database db, int _) async {
    await db.execute('''CREATE TABLE route_snapshots (
      owner TEXT NOT NULL, team TEXT NOT NULL, date TEXT NOT NULL,
      payload TEXT NOT NULL, saved_at TEXT NOT NULL,
      PRIMARY KEY(owner, team, date))''');
    await db.execute('''CREATE TABLE drafts (
      owner TEXT NOT NULL, execution_id TEXT NOT NULL, order_id INTEGER NOT NULL,
      payload TEXT NOT NULL, updated_at TEXT NOT NULL,
      PRIMARY KEY(owner, execution_id))''');
    await db.execute('''CREATE TABLE outbox (
      owner TEXT NOT NULL, execution_id TEXT NOT NULL, order_id INTEGER NOT NULL,
      payload TEXT NOT NULL, state TEXT NOT NULL, reason TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      PRIMARY KEY(owner, execution_id))''');
  }

  Future<void> _deleteDatabaseFiles(String path) async {
    for (final suffix in ['', '-wal', '-shm', '-journal']) {
      final file = File('$path$suffix');
      if (await file.exists()) await file.delete();
    }
  }

  String owner(ApiSession session) =>
      '${session.technician['id'] ?? session.technician['technicianId'] ?? session.technicianName}:${session.team['id'] ?? ''}';

  Future<void> saveRoute(ApiSession session, DayRoute route) async {
    final db = await _db;
    await db.transaction((tx) async {
      await tx.insert('route_snapshots', {
        'owner': owner(session),
        'team': '${session.team['id'] ?? ''}',
        'date': route.date,
        'payload': jsonEncode(route.toJson()),
        'saved_at': DateTime.now().toUtc().toIso8601String(),
      }, conflictAlgorithm: ConflictAlgorithm.replace);
    });
  }

  Future<({DayRoute route, DateTime savedAt})?> loadRoute(
    ApiSession session,
    String date,
  ) async {
    final rows = await (await _db).query(
      'route_snapshots',
      where: 'owner=? AND team=? AND date=?',
      whereArgs: [owner(session), '${session.team['id'] ?? ''}', date],
      limit: 1,
    );
    if (rows.isEmpty) return null;
    return (
      route: DayRoute.fromJson(
        jsonDecode(rows.first['payload']! as String) as Map<String, dynamic>,
      ),
      savedAt: DateTime.parse(rows.first['saved_at']! as String),
    );
  }

  Future<void> saveDraft(
    ApiSession session,
    String executionId,
    int orderId,
    Map<String, dynamic> payload,
  ) async {
    final now = DateTime.now().toUtc().toIso8601String();
    await (await _db).insert('drafts', {
      'owner': owner(session),
      'execution_id': executionId,
      'order_id': orderId,
      'payload': jsonEncode(payload),
      'updated_at': now,
    }, conflictAlgorithm: ConflictAlgorithm.replace);
  }

  Future<Map<String, dynamic>?> loadDraft(
    ApiSession session,
    String executionId,
  ) async {
    final rows = await (await _db).query(
      'drafts',
      where: 'owner=? AND execution_id=?',
      whereArgs: [owner(session), executionId],
      limit: 1,
    );
    return rows.isEmpty
        ? null
        : jsonDecode(rows.first['payload']! as String) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>?> loadOutboxRecord(
    ApiSession session,
    String executionId,
  ) async {
    final rows = await (await _db).query(
      'outbox',
      where: 'owner=? AND execution_id=?',
      whereArgs: [owner(session), executionId],
      limit: 1,
    );
    return rows.isEmpty
        ? null
        : jsonDecode(rows.first['payload']! as String) as Map<String, dynamic>;
  }

  Future<void> enqueue(
    ApiSession session,
    String executionId,
    int orderId,
    Map<String, dynamic> payload,
  ) async {
    final db = await _db;
    final now = DateTime.now().toUtc().toIso8601String();
    await db.transaction((tx) async {
      await tx.insert('outbox', {
        'owner': owner(session),
        'execution_id': executionId,
        'order_id': orderId,
        'payload': jsonEncode(payload),
        'state': 'pending',
        'reason': null,
        'created_at': now,
        'updated_at': now,
      }, conflictAlgorithm: ConflictAlgorithm.replace);
      await tx.delete(
        'drafts',
        where: 'owner=? AND execution_id=?',
        whereArgs: [owner(session), executionId],
      );
    });
  }

  Future<List<Map<String, Object?>>> pending(ApiSession session) async =>
      (await _db).query(
        'outbox',
        where: 'owner=? AND state IN (?,?)',
        whereArgs: [owner(session), 'pending', 'sending'],
        orderBy: 'created_at',
      );

  Future<List<Map<String, Object?>>> outbox(ApiSession session) async =>
      (await _db).query(
        'outbox',
        where: 'owner=? AND state != ?',
        whereArgs: [owner(session), 'synced'],
        orderBy: 'created_at',
      );

  Future<int> pendingCount(ApiSession session) async =>
      Sqflite.firstIntValue(
        await (await _db).rawQuery(
          'SELECT COUNT(*) FROM outbox WHERE owner=? AND state != ?',
          [owner(session), 'synced'],
        ),
      ) ??
      0;

  Future<void> updateOutbox(
    ApiSession session,
    String executionId,
    String state, {
    String? reason,
  }) async => (await _db).update(
    'outbox',
    {
      'state': state,
      'reason': reason,
      'updated_at': DateTime.now().toUtc().toIso8601String(),
    },
    where: 'owner=? AND execution_id=?',
    whereArgs: [owner(session), executionId],
  );

  Future<void> updateOutboxPayload(
    ApiSession session,
    String executionId,
    Map<String, dynamic> payload,
  ) async => (await _db).update(
    'outbox',
    {
      'payload': jsonEncode(payload),
      'updated_at': DateTime.now().toUtc().toIso8601String(),
    },
    where: 'owner=? AND execution_id=?',
    whereArgs: [owner(session), executionId],
  );

  Future<void> removeSynced(ApiSession session, String executionId) async =>
      (await _db).delete(
        'outbox',
        where: 'owner=? AND execution_id=?',
        whereArgs: [owner(session), executionId],
      );
}

import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as path;
import 'package:sqflite/sqflite.dart';

class OfflineQueueItem {
  const OfflineQueueItem({
    required this.id,
    required this.executionId,
    required this.payload,
    required this.createdAt,
    required this.attempts,
    required this.lastError,
    required this.state,
  });

  final String id;
  final String executionId;
  final Map<String, dynamic> payload;
  final DateTime createdAt;
  final int attempts;
  final String? lastError;
  final String state;
}

class OfflineQueueStorage {
  factory OfflineQueueStorage({String? databasePath}) {
    return OfflineQueueStorage._(
      databasePath: databasePath,
      isTestDatabase: false,
    );
  }

  factory OfflineQueueStorage.forTest({String? databasePath}) {
    return OfflineQueueStorage._(
      databasePath: databasePath,
      isTestDatabase: true,
    );
  }

  OfflineQueueStorage._({this._databasePath, required this._isTestDatabase});

  static int _nextId = 0;

  final String? _databasePath;
  final bool _isTestDatabase;
  Future<Database>? _database;

  Future<void> enqueue(Map<String, dynamic> payload) async {
    final createdAt = DateTime.now().toUtc();
    final executionId = payload['executionId'];
    if (executionId is! String || executionId.isEmpty) {
      throw ArgumentError.value(payload, 'payload', 'executionId is required');
    }

    await (await _openDatabase()).insert('offline_queue', {
      'id': _newId(createdAt),
      'execution_id': executionId,
      'payload': jsonEncode(payload),
      'created_at': createdAt.microsecondsSinceEpoch,
      'attempts': 0,
      'state': 'pending',
    });
  }

  Future<List<OfflineQueueItem>> pendingItems() async {
    final rows = await (await _openDatabase()).query(
      'offline_queue',
      // A record in flight is still queued until the API confirms success.
      // Keeping it visible prevents the UI from reporting an empty queue while
      // a network attempt is waiting for a response.
      where: 'state IN (?, ?, ?)',
      whereArgs: ['pending', 'syncing', 'failed'],
      orderBy: 'created_at ASC',
    );
    return rows.map(_itemFromRow).toList();
  }

  Future<void> markSyncing(String id) => _updateState(id, 'syncing');

  Future<void> markFailed(String id, String error) async {
    final database = await _openDatabase();
    await database.transaction((transaction) async {
      await transaction.rawUpdate(
        'UPDATE offline_queue '
        'SET state = ?, last_error = ?, attempts = attempts + 1 '
        'WHERE id = ?',
        ['failed', error, id],
      );
    });
  }

  Future<void> markPending(String id, String error) async {
    final database = await _openDatabase();
    await database.transaction((transaction) async {
      await transaction.rawUpdate(
        'UPDATE offline_queue '
        'SET state = ?, last_error = ?, attempts = attempts + 1 '
        'WHERE id = ?',
        ['pending', error, id],
      );
    });
  }

  Future<void> remove(String id) async {
    await (await _openDatabase()).delete(
      'offline_queue',
      where: 'id = ?',
      whereArgs: [id],
    );
  }

  Future<int> pendingCount() async {
    final result = await (await _openDatabase()).rawQuery(
      'SELECT COUNT(*) AS count FROM offline_queue '
      'WHERE state IN (?, ?, ?)',
      ['pending', 'syncing', 'failed'],
    );
    return Sqflite.firstIntValue(result) ?? 0;
  }

  Future<void> close() async {
    final database = _database;
    _database = null;
    if (database != null) await (await database).close();
  }

  Future<void> _updateState(String id, String state) async {
    final database = await _openDatabase();
    await database.transaction((transaction) async {
      await transaction.update(
        'offline_queue',
        {'state': state},
        where: 'id = ?',
        whereArgs: [id],
      );
    });
  }

  Future<Database> _openDatabase() {
    return _database ??= _createDatabase();
  }

  Future<Database> _createDatabase() async {
    final databasePath = _databasePath ?? await _defaultDatabasePath();
    return openDatabase(
      databasePath,
      version: 1,
      onCreate: (database, version) async {
        await database.execute('''
          CREATE TABLE offline_queue (
            id TEXT PRIMARY KEY,
            execution_id TEXT NOT NULL,
            payload TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            attempts INTEGER NOT NULL DEFAULT 0,
            last_error TEXT,
            state TEXT NOT NULL DEFAULT 'pending'
          )
        ''');
      },
    );
  }

  Future<String> _defaultDatabasePath() async {
    if (_isTestDatabase) {
      return path.join(
        Directory.systemTemp.path,
        'offline_queue_test_${DateTime.now().microsecondsSinceEpoch}.db',
      );
    }
    return path.join(await getDatabasesPath(), 'offline_queue.db');
  }

  String _newId(DateTime createdAt) {
    _nextId += 1;
    return '${createdAt.microsecondsSinceEpoch}-$_nextId';
  }

  OfflineQueueItem _itemFromRow(Map<String, Object?> row) {
    return OfflineQueueItem(
      id: row['id']! as String,
      executionId: row['execution_id']! as String,
      payload: Map<String, dynamic>.from(jsonDecode(row['payload']! as String)),
      createdAt: DateTime.fromMicrosecondsSinceEpoch(
        row['created_at']! as int,
        isUtc: true,
      ),
      attempts: row['attempts']! as int,
      lastError: row['last_error'] as String?,
      state: row['state']! as String,
    );
  }
}

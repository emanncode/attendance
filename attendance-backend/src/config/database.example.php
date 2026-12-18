<?php
class Database
{
  private string $host = "localhost";
  private string $db_name = "attendance_db";
  private string $username = "root";
  private string $password = "";
  public ?PDO $conn = null;

  public function getConnection(): ?PDO
  {
    $this->conn = null;
    try {
      $this->conn = new PDO(
        "mysql:host=" . $this->host . ";dbname=" . $this->db_name,
        $this->username,
        $this->password
      );
      $this->conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
      $this->conn->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    } catch (PDOException $e) {
      http_response_code(500);
      echo json_encode([
        'success' => false,
        'message' => 'Database connection failed: ' . $e->getMessage()
      ]);
      exit();
    }
    return $this->conn;
  }
}

## Troubleshooting

### "Access denied for user"
Create a dedicated database user instead of using root:
```sql
CREATE USER 'attendance_user'@'localhost' IDENTIFIED BY 'your_db_password';
GRANT ALL PRIVILEGES ON attendance_db.* TO 'attendance_user'@'localhost';
```

### "Permission denied"
Fix file permissions:
```bash
sudo chmod -R 755 /path/to/attendance-backend
sudo chown -R $USER:www-data /path/to/attendance-backend
```

### "Could not reach server"
Restart Apache:
```bash
sudo systemctl restart apache2
sudo systemctl status apache2
```

Check Apache logs:
```bash
sudo tail -f /var/log/apache2/attendance_error.log
```

## Development

**Start services:**
```bash
sudo systemctl start apache2
sudo systemctl start mysql
```

**Stop services:**
```bash
sudo systemctl stop apache2
sudo systemctl stop mysql
```

**View logs:**
```bash
# Apache error log
sudo tail -f /var/log/apache2/attendance_error.log

# Apache access log
sudo tail -f /var/log/apache2/attendance_access.log
```

## License

MIT License

## Author

EmannCode - Full Stack Developer